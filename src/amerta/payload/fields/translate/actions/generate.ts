"use server";

import { at } from "@/amerta/i18n/admin";
import { GoogleGenerativeAI } from "@google/generative-ai";
import { getPayload } from "payload";
import configPromise from "@payload-config";
import { headers } from "next/headers";

// Import specific utilities for server-side conversion
import { 
  convertMarkdownToLexical, 
  editorConfigFactory
} from "@payloadcms/richtext-lexical";
import { getAiSettings } from "@/amerta/core/utilities/ai-translate";
import { getServerSideURL } from "@/amerta/utilities/getURL";
import { isStaff } from "@/amerta/access/checkRole";


export const generateContentAction = async (
  dataToUpdate: Record<string, any>, 
  fieldTypes: Record<string, string>, 
  instruction: string, 
  locale: string
) => {
  const payload = await getPayload({ config: configPromise });
  const requestHeaders = await headers();
  const { user } = await payload.auth({ headers: requestHeaders });
  // Staff only: a signed-in shop customer is a user too, and this calls the shop's paid AI model
  if (!isStaff(user)) throw new Error(at("common_unauthorized"));

  const { apiKey, model: modelName } = await getAiSettings();
  const genAI = new GoogleGenerativeAI(apiKey);
  const referer = getServerSideURL();
  const model = genAI.getGenerativeModel({
    model: modelName || "gemini-1.5-flash",
    generationConfig: { responseMimeType: "application/json" },
  }, referer ? { customHeaders: { Referer: referer } } : undefined);

  const settings = await payload.findGlobal({ slug: "settings" });

  const prompt = `
    You are a Content Architect.
    TASK: Rewrite content based on the instruction: "${instruction}"
    TARGET LOCALE: ${locale}
    
    SITE CONTEXT:
    - Site Name: ${settings.siteTitle || "N/A"}
    - Site Description: ${settings.siteDescription || "N/A"}
    - Site Keywords: ${settings.siteKeywords || "N/A"}

    INPUT DATA: ${JSON.stringify(dataToUpdate)}
    
    RULES:
    1. Return a **FLAT JSON OBJECT**. Do NOT return an Array.
    2. Keys must match the INPUT DATA keys exactly (e.g., "content", "excerpt").
    3. Values must be valid **MARKDOWN STRINGS**. 
    4. Do not generate JSON structures for Rich Text, just the Markdown string.
  `;

  try {
    const result = await model.generateContent(prompt);
    const responseText = result.response.text();
    
    // Extract JSON safely
    const jsonMatch = responseText.match(/```json\s*([\s\S]*?)\s*```/i);
    let jsonString = (jsonMatch ? jsonMatch[1] : responseText) || "";
    if (!jsonMatch) {
      const fallbackMatch = jsonString.match(/(\{[\s\S]*\})|(\[[\s\S]*\])/);
      jsonString = fallbackMatch ? fallbackMatch[0] : jsonString;
    }
    
    let generatedData = JSON.parse(jsonString);

    // 🛠️ FIX 1: Handle Array response from AI
    if (Array.isArray(generatedData)) {
      // If it's an array of objects, merge them into one
      generatedData = generatedData.reduce((acc, curr) => ({ ...acc, ...curr }), {});
    }

    const finalData: Record<string, any> = {};
    const config = await configPromise;

    // Load editor config once for performance
    const editorConfig = await editorConfigFactory.default({ config });

    for (const [key, value] of Object.entries(generatedData)) {
      // 🛠️ FIX 2: Check correct key mapping
      if (fieldTypes[key] === "richText" && typeof value === "string") {
        try {
          // Server-side conversion
          const lexicalJSON = convertMarkdownToLexical({
            markdown: value,
            editorConfig: editorConfig, // Use the factory config
          });

          // Validate structure
          if (lexicalJSON && lexicalJSON.root) {
            finalData[key] = lexicalJSON;
          } else {
            console.warn(`Lexical conversion returned empty for ${key}`);
            finalData[key] = value; // Fallback
          }
        } catch (convError) {
          console.error(`Conversion failed for ${key}:`, convError);
          finalData[key] = value;
        }
      } else {
        // Standard fields (text, textarea)
        finalData[key] = value;
      }
    }

    return finalData;
  } catch (error: any) {
    console.error("AI Generation Error:", error);
    throw new Error(error.message || at("ai_generateFailed"));
  }
};