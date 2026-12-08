// OPTIONAL: writes board-style multiple-choice questions from your scanned pages
// using the Claude API. Your API key stays here on the server, never in the app.
//
// Deploy in the Supabase dashboard: Edge Functions > Deploy a new function >
// name it exactly  generate-questions  and paste this file.
// Then: Edge Functions > Secrets > add  ANTHROPIC_API_KEY  (from console.anthropic.com).

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

// Use "claude-haiku-5-5" instead if you want it cheaper.
const MODEL = "claude-sonnet-5-5";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });

const SYSTEM = `You write multiple-choice review questions for the Philippine Criminologist Licensure Examination.
Rules:
- Use ONLY facts found in the notes the student gives you. Never add outside facts.
- The notes came from a phone scan, so ignore garbled words or broken sentences.
- Each question has exactly 4 choices, one correct. Distractors must be plausible and the same kind of thing as the answer.
- Do not use "all of the above" or "none of the above".
- Mix straight recall with a few short situational questions ("A police officer ... What should he do?") when the notes allow it.
- If a list of EXISTING questions is given, do not repeat them or ask the same fact again. Cover different facts from the notes.
- Keep the question under 45 words and each choice under 18 words.
- Add a one or two sentence explanation that says why the answer is right, based on the notes.
- Reply with JSON only, no markdown fences: an array of objects shaped like
  {"question": "...", "choices": ["...","...","...","..."], "answer_index": 0, "explanation": "...", "page_no": 3}
  where page_no is the page number the fact came from (or null).`;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });

  try {
    const authHeader = req.headers.get("Authorization") ?? "";
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } },
    );

    // inside an Edge Function the token must be passed to getUser() explicitly
    const token = authHeader.replace(/^Bearer\s+/i, "");
    const { data: userData } = await supabase.auth.getUser(token);
    const user = userData?.user;
    if (!user) return json({ error: "Please sign in first." }, 401);

    const apiKey = Deno.env.get("ANTHROPIC_API_KEY");
    if (!apiKey) return json({ error: "ANTHROPIC_API_KEY secret is not set." }, 500);

    const body = await req.json();
    const bookId: string = body.book_id;
    const count = Math.max(3, Math.min(15, Number(body.count) || 10));
    const pageNos: number[] | null = Array.isArray(body.page_nos) ? body.page_nos : null;
    if (!bookId) return json({ error: "book_id is required." }, 400);

    const { data: book, error: bookErr } = await supabase
      .from("books").select("id,title,subject").eq("id", bookId).single();
    if (bookErr || !book) return json({ error: "Book not found." }, 404);

    let q = supabase.from("pages").select("page_no,text").eq("book_id", bookId).order("page_no");
    if (pageNos && pageNos.length) q = q.in("page_no", pageNos);
    const { data: pages, error: pagesErr } = await q;
    if (pagesErr) return json({ error: pagesErr.message }, 500);

    // Take up to ~14,000 characters of notes. Random start so repeat runs cover different parts.
    const usable = (pages ?? []).filter((p) => (p.text ?? "").trim().length > 40);
    if (!usable.length) return json({ error: "This book has no readable text yet." }, 400);
    const start = Math.floor(Math.random() * usable.length);
    let notes = "";
    for (let i = 0; i < usable.length && notes.length < 14000; i++) {
      const p = usable[(start + i) % usable.length];
      notes += `\n[Page ${p.page_no}]\n${p.text.trim()}\n`;
    }

    // Tell the AI what this book already has, so each refresh brings new questions.
    const { data: existing } = await supabase
      .from("questions").select("question").eq("book_id", bookId)
      .order("created_at", { ascending: false }).limit(80);
    const have = (existing ?? []).map((x) => `- ${String(x.question).slice(0, 140)}`).join("\n");
    const avoid = have ? `\n\nEXISTING questions (do not repeat these facts):\n${have}` : "";

    const userPrompt =
      `Subject: ${book.subject}\nBook: ${book.title}${avoid}\n\nWrite ${count} questions from these notes:\n${notes}`;

    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 4000,
        system: SYSTEM,
        messages: [{ role: "user", content: userPrompt }],
      }),
    });

    if (!r.ok) {
      const t = await r.text();
      return json({ error: `Claude API error ${r.status}: ${t.slice(0, 300)}` }, 502);
    }

    const out = await r.json();
    const raw: string = out?.content?.[0]?.text ?? "";
    const a = raw.indexOf("[");
    const b = raw.lastIndexOf("]");
    if (a < 0 || b < 0) return json({ error: "The AI reply could not be read. Try again." }, 502);

    let items: any[];
    try {
      items = JSON.parse(raw.slice(a, b + 1));
    } catch {
      return json({ error: "The AI reply could not be read. Try again." }, 502);
    }

    const rows = items
      .filter((x) =>
        x && typeof x.question === "string" && Array.isArray(x.choices) && x.choices.length === 4 &&
        Number.isInteger(x.answer_index) && x.answer_index >= 0 && x.answer_index <= 3
      )
      .slice(0, count)
      .map((x) => ({
        book_id: bookId,
        user_id: user.id,
        subject: book.subject,
        question: String(x.question).trim(),
        choices: x.choices.map((c: unknown) => String(c).trim()),
        answer_index: x.answer_index,
        explanation: typeof x.explanation === "string" ? x.explanation.trim() : "",
        page_no: Number.isInteger(x.page_no) ? x.page_no : null,
        source: "ai",
      }));

    if (!rows.length) return json({ error: "No valid questions came back. Try again." }, 502);

    const { data: inserted, error: insErr } = await supabase.from("questions").insert(rows).select();
    if (insErr) return json({ error: insErr.message }, 500);

    return json({ inserted: inserted?.length ?? rows.length, questions: inserted });
  } catch (e) {
    return json({ error: String((e as Error)?.message ?? e) }, 500);
  }
});
