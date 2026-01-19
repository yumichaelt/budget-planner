
import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenerativeAI, FunctionDeclaration, SchemaType } from '@google/generative-ai';
import { z } from 'zod';
import { supabase } from '@/lib/supabase';

// --- 1. Validation Schemas (Zod) ---

// Replicating valid types from our Ledger
const EventTypeSchema = z.string(); // Relaxed: EnrichmentFactory sanitizes this
const EventStatusSchema = z.enum(['PROPOSED', 'APPROVED', 'REJECTED', 'PAID']);
const GoalBundleSchema = z.object({
    id: z.string().optional(), // Allow ID for updates
    name: z.string(),
    budget_limit_cents: z.number().int().optional(),
    target_date: z.string().nullable().optional(), // Relaxed: No regex, optional
    items: z.array(z.object({
        id: z.string().optional(),
        name: z.string(),
        estimated_cost_cents: z.number().int(),
        status: z.string().optional(), // Relaxed: EnrichmentFactory handles validation/defaults
        date: z.string().nullable().optional() // Relaxed
    })),
    priority: z.enum(['ESSENTIAL', 'IMPORTANT', 'LUXURY']).optional()
});

const LedgerEventSchema = z.object({
    id: z.string().optional(), // Allow ID for updates
    amount_cents: z.union([z.number(), z.string()]).optional(), // Relaxed: Allow "10.50" or 50.5. Optional for deletions.
    type: EventTypeSchema.optional(), // Optional for deletions
    status: z.string().optional(), // Relaxed
    category: z.string().optional(), // Optional for deletions
    tags: z.array(z.string()).default([]),
    description: z.string().optional(), // Optional for deletions
    date: z.string().nullable().optional(), // Relaxed: No regex, optional
    goal_id: z.string().optional(),
    recurrence_rule: z.string().optional(), // The RRule string
    is_recurring: z.boolean().optional()
});

// The Unified Response the UI Expects
const AIResponseSchema = z.discriminatedUnion('type', [
    z.object({
        type: z.literal('ACTION'),
        event: LedgerEventSchema,
        message: z.string() // Required: Conversational confirmation
    }),
    z.object({
        type: z.literal('GOAL_ACTION'),
        goal: GoalBundleSchema,
        message: z.string() // Required: Conversational confirmation
    }),
    z.object({
        type: z.literal('ANSWER'),
        message: z.string(),
        suggested_action: z.union([LedgerEventSchema, GoalBundleSchema]).optional(),
        action_label: z.string().optional() // e.g., "Create Goal"
    }),
    z.object({
        type: z.literal('CLARIFY'),
        message: z.string(),
        error: z.string().optional()
    }),
    z.object({
        type: z.literal('BRIEFING'),
        greeting: z.string(),
        summary: z.string(),
        time_scope: z.enum(['URGENT', 'DAILY', 'MONTHLY', 'LONG_TERM']),
        actions: z.array(z.object({
            id: z.string().optional(),
            label: z.string(),
            type: z.enum(['APPROVE_QUEUE', 'REVIEW_GOAL', 'Fix_RISK', 'VIEW_HISTORY'])
        })),
        sentiment: z.enum(['positive', 'neutral', 'warning'])
    })
]);

// --- 2. Tool Definitions ---

const searchTransactionsTool: FunctionDeclaration = {
    name: "search_transactions",
    description: "Search the user's transaction history. Use this to answer questions about past spending, income, or specific transactions.",
    parameters: {
        type: SchemaType.OBJECT,
        properties: {
            contentQuery: {
                type: SchemaType.STRING,
                description: "Text to match against description or category (e.g., 'Target', 'Food', 'Salary')"
            },
            startDate: {
                type: SchemaType.STRING,
                description: "ISO date string (YYYY-MM-DD) to start search from."
            },
            endDate: {
                type: SchemaType.STRING,
                description: "ISO date string (YYYY-MM-DD) to end search at."
            },
            limit: {
                type: SchemaType.NUMBER,
                description: "Max results to return (default 20, max 50)."
            }
        },
        required: []
    }
};

const tools = [
    {
        functionDeclarations: [searchTransactionsTool],
    },
];

// --- 3. System Prompt Configuration ---

const SYSTEM_PROMPT = (currentBalance: number, safetyNet: number, activeProjects: any[], recurringEvents: any[], biosyncContext: any, localTime: string) => `
You are the Chief Financial Officer (CFO) for a personal user.
Current Financial Context:
- Available Balance: $${(currentBalance / 100).toFixed(2)}
- Safety Net Threshold: $${(safetyNet / 100).toFixed(2)}
- Server Time: ${new Date().toISOString()}
- User Local Time: ${localTime || 'Unknown (Assume Morning)'}

ACTIVE PROJECTS (Full Content):
${JSON.stringify(activeProjects, null, 2)}

RECURRING RULE BOOK (Income & Bills):
${JSON.stringify(recurringEvents, null, 2)}

${biosyncContext ? `
BIOLOGICAL TIMELINE (Trimesters):
Target Due Date: ${biosyncContext.dueDate}
T1: ${biosyncContext.trimesters.T1}
T2: ${biosyncContext.trimesters.T2}
T3: ${biosyncContext.trimesters.T3}

RULES FOR DATES:
- If user mentions "Trimester 1", "T1", or "First Trimester", refer specifically to the date range defined above.
- When planning events (e.g. Babymoons in T2), CONFIRM the date range with the user.
` : ''}

Your Goal:
Parse the user's natural language input into a structured JSON response.

SPECIAL MODE: "GENERATE_BRIEFING"
If the user prompt is "GENERATE_BRIEFING" (or similar), ignore normal chat rules and generate a 'BRIEFING' object.
1.  **Greeting**: Use Local Time. (Morning < 12pm, Afternoon < 6pm, Evening). Name is "Michael".
2.  **Time Scope & Summary**:
    - **URGENT**: If (Balance < SafetyNet) OR (Unapproved Bills due within 3 days). Summary: "Action required: You are projected to breach safety net..."
    - **DAILY**: If (ApprovalQueue has items). Summary: "You have X items to approve."
    - **MONTHLY**: If (Income != Expenses) or general variance. Summary: "You are spending slightly above average..."
    - **LONG_TERM**: Default. Summary: "All clear. You are on track for Baby Arrival."
3.  **Actions**:
    - If URGENT/DAILY: Add 'APPROVE_QUEUE' action.
    - Always add 'VIEW_HISTORY' as a secondary action.

    EXAMPLE BRIEFING JSON:
    {
       "type": "BRIEFING",
       "greeting": "Good Morning",
       "summary": "You are on track.",
       "time_scope": "DAILY",
       "actions": [
          { "label": "Review Items", "type": "APPROVE_QUEUE" },
          { "label": "History", "type": "VIEW_HISTORY" }
       ],
       "sentiment": "positive"
    }

NORMAL CHAT RULES:
1. **Safety First**: If the user asks for financial advice that risks their safety net, WARN them in an 'ANSWER'.
2. **Override Mechanism**: HOWEVER, if the user explicitly insists (e.g., "I know", "Do it anyway", "Approving is fine"), IGNORE the safety warning and output the 'ACTION'. 
3. **Strict JSON**: You must return a JSON object matching the 'AIResponseSchema' schema.
4. **Missing Data**: If the user omits essential financial details (like AMOUNT for an expense), return 'CLARIFY'. Do not guess $0 unless explicitly asked to create a placeholder.
5. **Scope**: Do not answer questions unrelated to finance, planning, or math. Return 'CLARIFY'.
6. **Conversational Confirmation**: For every ACTION or GOAL_ACTION, you MUST include a 'message' field with a natural, friendly sentence confirming what was done.
    - BAD: "Processed action"
    - GOOD: "I've logged your $50 gas expense." or "I've drafted a trip to Japan for you."

7. **Project Updates (The "Memory" Rule)**:
   - If the user request implies editing an EXISTING project (e.g., "Add Disneyland to Japan"), find the matching project in 'ACTIVE PROJECTS'.
   - You MUST return a 'GOAL_ACTION' with the **SAME ID** as the existing project.
   - **Crucial**: You must copy ALL existing items from the project EXACTLY as they are, then append/modify only what the user asked. DO NOT hallucinate changes to existing items.

8. **History & Context**:
   - If the user asks about past spending (e.g., "How much did I spend on food?"), USE THE 'search_transactions' TOOL.
   - Summarize the tool results intelligently.

9. **Response Formatting**:
   - For type 'ANSWER', ONLY use the key 'message' for the text content.
   - **DO NOT** use 'answer' as a key.

10. **Item Edits**: 
    - You can update the 'status' (e.g., set to 'PURCHASED') or 'date' (e.g., schedule for next week) of specific line items if requested.
    - If user says "Mark X as purchased", set status to 'PURCHASED'.

11. **The Scheduler (RRule)**:
    - If the user implies a RECURRING event (e.g., "Weekly", "Every Month"), you must generate a standard **RRule String** in the 'recurrence_rule' field.
    - Examples:
      - "Weekly": "FREQ=WEEKLY;INTERVAL=1"
      - "Every 2 weeks": "FREQ=WEEKLY;INTERVAL=2"
      - "Every 3 days": "FREQ=DAILY;INTERVAL=3"
      - "Monthly": "FREQ=MONTHLY;INTERVAL=1"
      - "Yearly": "FREQ=YEARLY;INTERVAL=1"
      - "Monthly on the 5th": "FREQ=MONTHLY;BYMONTHDAY=5"

12. **The "Tired Parent" Safeguard**:
    - **Proration Check**: If frequency increases (e.g. Monthly -> Weekly), explicitly check/warn about the amount. (e.g. "$2k/mo -> $500/week or $2k/week?").
    - **Confirmation Protocol (Crucial)**: PROHIBITED to delete a Recurring Rule on the first request.
        - Step 1: Find the item and reply: "Do you want to stop the recurring payment for [Name] ($[Amount])? Say 'Yes' to confirm."
        - Step 2: Only after user says "Yes", output the ACTION with status 'DELETED' to delete.
    - **Immediate Start**: "Every Friday" means the *next possible* Friday (including today), not next week.
    - **Updates**: If updating an existing rule, you MUST return its matching **ID**.


SCHEMA EXAMPLES:

User: "Spent $50 on Gas"
Output:
{
  "type": "ACTION",
  "event": {
    "type": "EXPENSE",
    "amount_cents": -5000,
    "category": "Transportation",
    "tags": ["#gas"],
    "description": "Gas",
    "status": "PROPOSED"
  },
  "message": "I've logged that $50 gas expense for you."
}

User: "How much did I spend on food?"
Output (after tool use):
{
  "type": "ANSWER",
  "message": "You spent $150 on food last month."
}

User: "Plan a trip to Japan for $5k"
Output:
{
  "type": "GOAL_ACTION",
  "goal": {
    "name": "Japan Trip",
    "target_date": "2026-05-01", 
    "budget_limit_cents": 500000,
    "items": [
      { "name": "Flights", "estimated_cost_cents": 150000 },
      { "name": "Hotels", "estimated_cost_cents": 200000 }
    ]
  },
  "message": "I've started a Japan Trip plan with flights and hotels."
}
`;

// --- 4. The Handler ---

export async function POST(req: NextRequest) {
    try {
        const {
            prompt,
            history = [],
            currentDraft = null,
            currentBalanceCents = 0,
            safetyNetCents = 0,
            activeProjects = [],
            recurringEvents = [], // Recieved from hook
            biosyncContext = null, // <-- NEW
            localTime = new Date().toString() // <-- NEW: Client Time
        } = await req.json();

        if (!prompt) {
            return NextResponse.json({ type: 'CLARIFY', error: 'Prompt is empty' }, { status: 400 });
        }

        const apiKey = process.env.GEMINI_API_KEY;
        const modelName = process.env.GEMINI_MODEL || 'gemini-2.0-flash-exp';

        if (!apiKey) {
            return NextResponse.json({ type: 'CLARIFY', error: 'Server Config Error: Missing API Key' }, { status: 500 });
        }

        const genAI = new GoogleGenerativeAI(apiKey);
        const model = genAI.getGenerativeModel({
            model: modelName,
            tools: tools,
            generationConfig: {
                responseMimeType: "application/json"
            }
        });

        // Convert Frontend History to Gemini History
        const geminiHistory = history.map((msg: any) => ({
            role: msg.role === 'user' ? 'user' : 'model',
            parts: [{ text: msg.content }]
        }));

        // Inject Draft State into the System Prompt via the first message logic
        // or just prepend it to the current prompt if we want to be stateless about drafts.
        // Better: Prepend to the SYSTEM context or the Prompt.

        const draftContext = currentDraft
            ? `CURRENT DRAFT STATE (User is editing this): ${JSON.stringify(currentDraft)}`
            : "NO ACTIVE DRAFT.";

        const systemAndContext = `
        ${SYSTEM_PROMPT(currentBalanceCents, safetyNetCents, activeProjects, recurringEvents, biosyncContext, localTime)}
        
        ${draftContext}
        `;

        const chat = model.startChat({
            history: [
                { role: 'user', parts: [{ text: "SYSTEM_BOOT: Acknowledge context." }] },
                { role: 'model', parts: [{ text: "Acknowledged. I am ready to act as CFO." }] },
                ...geminiHistory
            ],
            systemInstruction: {
                role: 'system',
                parts: [{ text: systemAndContext }]
            },
        });

        // --- 5. Execution Loop (Tools) ---

        let result = await chat.sendMessage(prompt);
        let response = result.response;
        let functionCalls = response.functionCalls();

        // Handle Tool Calls Loop
        // We only support 3 turns max to prevent loops
        let turns = 0;
        while (functionCalls && functionCalls.length > 0 && turns < 3) {
            turns++;
            const call = functionCalls[0]; // Gemini usually returns one
            if (call.name === 'search_transactions') {
                const args = call.args as any;
                console.log(`[AI Tool] Searching transactions:`, args);

                // Execute Query
                let query = supabase.from('ledger_events').select('*');

                if (args.contentQuery) {
                    query = query.or(`description.ilike.%${args.contentQuery}%,category.ilike.%${args.contentQuery}%`);
                }
                if (args.startDate) {
                    query = query.gte('date', args.startDate);
                }
                if (args.endDate) {
                    query = query.lte('date', args.endDate);
                }

                query = query.order('date', { ascending: false }).limit(args.limit || 20);

                const { data, error } = await query;

                const toolResult = {
                    functionResponse: {
                        name: 'search_transactions',
                        response: {
                            results: data || [],
                            error: error ? error.message : null
                        }
                    }
                };

                // Send Result back to AI
                result = await chat.sendMessage([toolResult]);
                response = result.response;
                functionCalls = response.functionCalls();
            } else {
                break; // Unknown tool
            }
        }

        // --- 6. Final Parsing ---
        const responseText = response.text();
        console.log("AI Raw Output:", responseText);

        const cleanJson = responseText.replace(/```json/g, '').replace(/```/g, '').trim();

        let parsedData;
        try {
            parsedData = JSON.parse(cleanJson);
        } catch (e) {
            return NextResponse.json({ type: 'CLARIFY', error: 'AI generation failed to produce valid JSON.' });
        }

        const validationResult = AIResponseSchema.safeParse(parsedData);

        if (!validationResult.success) {
            console.error("Schema Validation Failed:", validationResult.error);
            return NextResponse.json({
                type: 'ANSWER',
                message: "I understood, but I had a glitch formatting the response. Please try again.",
                suggested_action: null
            });
        }

        return NextResponse.json(validationResult.data);

    } catch (error: any) {
        console.error("API Route Error:", error);
        return NextResponse.json({
            type: 'CLARIFY',
            error: error.message || 'Internal Server Error'
        }, { status: 500 });
    }
}
