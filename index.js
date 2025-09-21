const functions = require("firebase-functions");
const pdfParse = require("pdf-parse");
const axios = require("axios");

// Optional: keywords to roughly validate if it's a pitch deck
const pitchDeckKeywords = [
  "problem", "solution", "market", "product", "business model",
  "traction", "go-to-market", "competition", "team", "financials", "ask"
];

function isPitchDeck(text) {
  const lowerText = text.toLowerCase();
  let matchCount = 0;
  pitchDeckKeywords.forEach(keyword => {
    if (lowerText.includes(keyword)) matchCount++;
  });
  return matchCount >= 3;
}

exports.processPitchDeck = functions.https.onRequest(async (req, res) => {
  try {
    const { pdfBase64, question } = req.body;

    let prompt = "";

    if (pdfBase64) {
      // Handle PDF
      const buffer = Buffer.from(pdfBase64, "base64");

      let pdfData;
      try {
        pdfData = await pdfParse(buffer);
      } catch (err) {
        console.error("PDF parsing failed:", err);
        return res.status(500).send({ error: "Failed to parse PDF" });
      }

      const text = pdfData.text || "";

      if (!text || text.length < 50) {
        return res.status(400).send({ 
          summary: "⚠️ Could not extract readable text from this PDF. Please upload a proper pitch deck."
        });
      }

      if (!isPitchDeck(text)) {
        return res.status(400).send({ 
          summary: "⚠️ This does not look like a valid startup pitch deck. Please upload a proper pitch deck PDF."
        });
      }

      // PDF prompt
      prompt = `
You are an AI Analyst. Summarize ONLY the startup pitch deck content below.
Provide 3-5 bullet points under these headings:
- Problem
- Solution
- Market & Traction
- Business Model
- Team & Funding Ask
- Risks

Pitch Deck Content:
${text}
      `;
    } else if (question) {
      // Handle user question
      prompt = `
You are an AI Analyst. Answer the following user question concisely and clearly:

User Question:
${question}
      `;
    } else {
      return res.status(400).send({ error: "No PDF or question provided." });
    }

    // Call Gemini API
    const geminiResponse = await axios.post(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash-latest:generateContent",
      {
        contents: [{ parts: [{ text: prompt }] }]
      },
      {
        headers: { "Content-Type": "application/json" },
        params: { key: "AIzaSyClbTWysjHh0ZpBEZgxgocdl0KPIIivSSs" } // replace with your Gemini API key
      }
    );

    const summary =
      geminiResponse.data.candidates?.[0]?.content?.parts?.[0]?.text ||
      "No summary generated";

    res.status(200).send({ summary });

  } catch (error) {
    console.error("Error processing request:", error);
    res.status(500).send({ error: error.message });
  }
});
