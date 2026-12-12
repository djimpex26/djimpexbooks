// DJ Impex Books: reads a scanned or emailed bill with Claude and returns its details as JSON.
// Deploy:  supabase functions deploy scan-bill
// Secret:  supabase secrets set ANTHROPIC_API_KEY=sk-ant-...   (Supabase > Edge Functions > Secrets)
// Only logins listed in public.app_users can call it.
import Anthropic from "npm:@anthropic-ai/sdk";
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const party = {
  type: "object",
  additionalProperties: false,
  required: ["name", "gstin", "pan", "state_code", "address", "phone"],
  properties: {
    name: { type: "string", description: "Business name exactly as printed, without M/s." },
    gstin: { type: "string", description: "15-character GSTIN in capitals, or empty." },
    pan: { type: "string", description: "10-character PAN in capitals if printed (job workers often show only a PAN), else characters 3-12 of the GSTIN, else empty." },
    state_code: { type: "string", description: "Two-digit GST state code (e.g. 07 Delhi), from the GSTIN or address; empty if unknown." },
    address: { type: "string" },
    phone: { type: "string" },
  },
};

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["is_bill", "doc_type", "seller", "buyer", "invoice_no", "invoice_date", "place_of_supply", "lines", "totals", "confidence", "notes"],
  properties: {
    is_bill: { type: "boolean", description: "False when the file is not a GST invoice, bill, credit note or debit note." },
    doc_type: {
      type: "string",
      enum: ["purchase", "sales", "credit_note", "debit_note", "other"],
      description: "From OUR company's point of view: 'sales' when our company is the seller, 'purchase' when our company is the buyer. credit_note/debit_note keep the document's own title.",
    },
    seller: party,
    buyer: party,
    invoice_no: { type: "string" },
    invoice_date: { type: "string", description: "YYYY-MM-DD, or empty." },
    place_of_supply: { type: "string", description: "Two-digit state code of the place of supply, or empty." },
    lines: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["description", "hsn", "qty", "unit", "rate", "discount_pct", "taxable", "gst_rate", "cgst", "sgst", "igst", "amount"],
        properties: {
          description: { type: "string" },
          hsn: { type: "string", description: "HSN or SAC code as printed (digits only)." },
          qty: { type: "number", description: "Use 1 for charges without a quantity." },
          unit: { type: "string", description: "PCS, MTR, KGS, SET, NOS, etc." },
          rate: { type: "number", description: "Rate per unit before tax." },
          discount_pct: { type: "number" },
          taxable: { type: "number", description: "Taxable value of the line." },
          gst_rate: { type: "number", description: "Total GST % for the line (CGST+SGST, or IGST): 0, 3, 5, 12, 18, 28 or 40." },
          cgst: { type: "number" },
          sgst: { type: "number" },
          igst: { type: "number" },
          amount: { type: "number", description: "Taxable plus tax for the line." },
        },
      },
    },
    totals: {
      type: "object",
      additionalProperties: false,
      required: ["taxable", "cgst", "sgst", "igst", "round_off", "total"],
      properties: {
        taxable: { type: "number" }, cgst: { type: "number" }, sgst: { type: "number" },
        igst: { type: "number" }, round_off: { type: "number" }, total: { type: "number" },
      },
    },
    confidence: { type: "string", enum: ["high", "medium", "low"] },
    notes: { type: "string", description: "Anything unclear: unreadable parts, totals that do not add up, freight or other charges, multiple bills in one file." },
  },
};

const SYSTEM = `You read Indian GST tax invoices, bills of supply, credit notes and debit notes for a small garment business's accounts.
Return exactly what the document shows. Never invent a GSTIN, HSN code or amount: leave text empty and numbers 0 when they are not printed or not readable, and say so in notes.
Each item row on the bill becomes one line. Freight, packing or other charges that carry GST become their own line with qty 1. Ignore pre-printed headings and bank details.
When a line's GST rate is not printed per line, work it out from the tax summary of the bill.
Dates are usually printed day first (DD-MM-YYYY or DD/MM/YY); convert them to YYYY-MM-DD.
If a file holds more than one bill, read the first one and say so in notes.`;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Use POST" }, 405);

  const auth = req.headers.get("Authorization") ?? "";
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: auth } },
  });
  const { data: member, error: memberErr } = await sb.rpc("is_app_user");
  if (memberErr || member !== true) return json({ error: "This login is not allowed to use the books." }, 403);

  const key = Deno.env.get("ANTHROPIC_API_KEY");
  if (!key) return json({ error: "AI scanning is not set up yet: add the ANTHROPIC_API_KEY secret in Supabase." }, 503);

  let body: { files?: { name?: string; type?: string; data?: string }[]; company?: { name?: string; gstin?: string; state?: string } };
  try { body = await req.json(); } catch { return json({ error: "Bad request" }, 400); }
  const files = (body.files ?? []).filter((f) => f.data && f.type);
  if (!files.length) return json({ error: "No pages were sent." }, 400);
  if (files.length > 20) return json({ error: "Send at most 20 pages for one bill." }, 400);

  const content: Anthropic.Beta.BetaContentBlockParam[] = [];
  for (const f of files) {
    if (f.type === "application/pdf") {
      content.push({ type: "document", source: { type: "base64", media_type: "application/pdf", data: f.data! } });
    } else if (["image/jpeg", "image/png", "image/webp", "image/gif"].includes(f.type!)) {
      content.push({ type: "image", source: { type: "base64", media_type: f.type as "image/jpeg", data: f.data! } });
    }
  }
  if (!content.length) return json({ error: "Only PDF, JPEG, PNG and WEBP files can be read." }, 400);
  const co = body.company ?? {};
  content.push({
    type: "text",
    text: `Our company: ${co.name || "D J IMPEX"}${co.gstin ? `, GSTIN ${co.gstin}` : ""}${co.state ? `, state code ${co.state}` : ""}.\n` +
      `Read this bill (${files.length} page${files.length > 1 ? "s" : ""}) and return its details.`,
  });

  const client = new Anthropic({ apiKey: key });
  try {
    const msg = await client.beta.messages.create({
      model: "claude-opus-5-5",
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: SYSTEM,
      output_config: { effort: "medium", format: { type: "json_schema", schema: SCHEMA } },
      messages: [{ role: "user", content }],
    } as Anthropic.Beta.MessageCreateParamsNonStreaming);
    if (msg.stop_reason === "refusal") return json({ error: "The AI declined to read this file." }, 422);
    if (msg.stop_reason === "max_tokens") return json({ error: "The bill was too long to read in one go. Scan fewer pages." }, 422);
    const text = msg.content.find((b) => b.type === "text");
    if (!text || text.type !== "text") return json({ error: "The AI returned nothing." }, 502);
    return json({ bill: JSON.parse(text.text), usage: msg.usage });
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) return json({ error: "Too many bills at once. Wait a minute and try again." }, 429);
    if (e instanceof Anthropic.AuthenticationError) return json({ error: "The Anthropic API key in Supabase is not valid." }, 503);
    if (e instanceof Anthropic.BadRequestError) return json({ error: "The file could not be read: " + e.message }, 400);
    if (e instanceof Anthropic.APIError) return json({ error: `AI service error ${e.status}. Try again.` }, 502);
    return json({ error: String((e as Error)?.message ?? e) }, 500);
  }
});
