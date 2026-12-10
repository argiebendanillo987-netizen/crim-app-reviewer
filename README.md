# Criminology Reviewer

Scan your reviewer pages with your phone camera, fix the text, read it as an ebook and practice board-style questions. Plain HTML, CSS and JavaScript, so you can edit it in Acode.

- Photos go straight from the camera to your private cloud library. They are never saved to your phone gallery.
- The text on each page is read automatically (OCR). You can copy it, edit it, and export the whole book as EPUB, PDF or TXT.
- Quizzes use the six Criminologist Licensure Examination subjects and their weights (CLJ 20, LEA 15, CDI 20, FS 15, CRIM 20, CA 10).
- After you finish uploading, press **Save photos for offline** once. After that you can read, edit and take quizzes with no internet.

## Upload to GitHub
All files in this folder go in the **root** of your repository, side by side with `index.html`. No folders are needed.
1. Open your repository, choose **Add file > Upload files**, select every file from the zip and commit. Replace the old ones when asked.
2. **Settings > Pages**: branch `main`, folder `/ (root)`.
3. Open your site link on your phone, sign in, then use the browser menu **Add to Home screen**.

If the page stays on "Loading…" or says "The app could not start", read the message on screen. It names the file that is missing. Every file listed here must be in the repository root.

## Supabase (one time)
1. `config.js`: `SUPABASE_URL` is the Project URL only, like `https://xxxx.supabase.co` (nothing after `.co`). `SUPABASE_ANON_KEY` is the anon or publishable key from **Project Settings > API**. Never use the service_role key.
2. In Supabase open **SQL Editor > New query**, paste everything from `schema.sql` and press **Run**. This creates your tables, a private `scans` bucket, and rules so only you can see your own data.
3. Optional: **Authentication > Providers > Email**, turn off **Confirm email** so you do not have to wait for a confirmation email.

## AI-written questions (optional, free)
The app already makes questions from your notes with no key and no internet. This step adds better-worded AI questions, and it works with a free key.
1. Get a free key at aistudio.google.com (**Get API key**). No payment card is needed on the free plan, but check Google's current free limits and terms.
2. In Supabase open **Edge Functions > Deploy a new function**. Name it exactly `generate-questions` and paste `generate-questions.ts` (replace the old one if you already deployed it).
3. **Edge Functions > Secrets**: add `AI_API_KEY` with your key.
4. In the app open a book, tap **Quiz**, then **Make 10 AI questions**.

Other free options: add the secret `AI_PROVIDER` set to `groq` or `openrouter` and use a key from that site. If you ever get a "model not found" error, add the secret `AI_MODEL` with a current model name from the provider's website. `AI_PROVIDER` = `anthropic` still works if you buy a Claude key later.

## Using it
1. **New book**: type a title, pick the board subject, then **Start scanning**.
2. **Scan**: tap the shutter for each page. Hold the phone parallel to the page in good light.
3. **Fix text**: open any page. Yellow words are the ones the reader was unsure about. Edits save automatically.
4. **Read** tab: reads like an ebook. **Aa** changes size and theme.
5. **Quiz** tab: practice by book or subject, review missed questions, or run a mock board exam.
6. **Export**: on the book screen, **Export ebook**.

## Going offline
In **Settings**, press **Save all photos for offline** while on Wi-Fi. Text and questions are saved on the phone automatically. Scanning new pages needs internet.

## Things to know
- Text accuracy is best on printed pages in good light. Check the yellow words.
- The photo is cleaned up but not cropped, so keep the page filling the frame.
- Questions made from your notes are rough. AI questions are usually better, but free models can make mistakes: check answers against your book.
- The mock exam passing mark (average 75, no subject below 60) is set in `config.js`. Check the latest PRC rules.
- Signing out removes the offline copy from that phone. Your cloud library stays.
- Light and dark mode: use the sun and moon switch on the Books and Quiz screens, or in Settings. The reader also has Paper, Sepia and Night page colors under **Aa**.
- If the app looks out of date after an update, change `VER` in `sw.js` to a new name.

## Files
`index.html`, `app.css`, `app.js` (screens), `store.js` (cloud and offline data), `scanner.js` (camera, clean-up, text reading), `quiz.js`, `epub.js`, `config.js`, `sw.js`, `manifest.webmanifest`, `icon-192.png`, `icon-512.png`, plus `schema.sql` and `generate-questions.ts` for Supabase.
