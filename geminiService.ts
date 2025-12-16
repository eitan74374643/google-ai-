import { GoogleGenAI, Type } from "@google/genai";
import { ProductData } from "../types";

// Initialize the Gemini client
const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

const HISTORY_KEY = 'affiliate_keyword_history';

/**
 * Uses Gemini 2.5 Flash Lite with Anti-Repetition Logic.
 */
export const suggestTrendingKeyword = async (): Promise<string> => {
  try {
    // 1. Get History
    const historyStr = localStorage.getItem(HISTORY_KEY);
    const history: string[] = historyStr ? JSON.parse(historyStr) : [];
    const forbiddenWords = history.slice(-50).join(", "); // Send last 50 words to avoid

    // 2. Rotate Categories for Variety
    const categories = [
      "Innovative Tech Gadgets",
      "Smart Home Solutions",
      "Car Accessories & Cleaning",
      "Unique Kitchen Tools",
      "Travel Essentials",
      "Problem Solving Tools"
    ];
    const randomCategory = categories[Math.floor(Math.random() * categories.length)];

    const prompt = `
      Task: Generate ONE specific, high-conversion, viral product keyword for AliExpress.
      Category focus: ${randomCategory}.
      
      Constraints:
      1. The product must be "attractive" and solve a problem.
      2. DO NOT use generic terms like "phone" or "laptop". Use specific terms like "GaN Charger", "Magnetic Powerbank", "Portable Steam Iron".
      3. CRITICAL: Do NOT suggest any of these previously used keywords: [${forbiddenWords}].
      4. Return ONLY the keyword in English. No punctuation.
    `;

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash-lite',
      contents: prompt,
      config: {
        temperature: 1.2, // High temperature for more creativity
      }
    });

    const newKeyword = response.text?.trim() || "Magnetic Power Bank";

    // 3. Save to History
    history.push(newKeyword);
    if (history.length > 100) history.shift(); // Keep max 100
    localStorage.setItem(HISTORY_KEY, JSON.stringify(history));

    return newKeyword;
  } catch (error) {
    console.warn("Gemini Keyword Suggestion Failed:", error);
    return "Smart Home Gadget";
  }
};

/**
 * NEW: Analyzes a list of products and picks the best one for dropshipping/affiliate.
 */
export const selectBestProductFromList = async (products: any[]): Promise<string | null> => {
  // 1. Prepare lightweight list (Title, Price, Orders, Rating) to save tokens
  // We limit to top 30 filtered results to fit context window comfortably
  const candidates = products.slice(0, 30).map(p => ({
    id: p.itemId,
    title: p.title.substring(0, 80), // Truncate title
    price: p.salePrice || p.originalPrice,
    orders: p.orders,
    rating: p.avgRating
  }));

  if (candidates.length === 0) return null;

  const prompt = `
    You are an expert dropshipping product researcher for the Israeli market.
    I have a list of products that have already passed the 4.8 star / 500 order filter.
    
    Task: Select the ONE product that has the highest potential to go VIRAL on Telegram.
    
    Selection Criteria:
    1. "Wow" Factor: Is it a cool gadget or problem solver?
    2. Visual Appeal: Does it look like it has good marketing potential?
    3. Not Generic: Avoid plain cables, standard cases, or boring parts.
    
    Candidate List:
    ${JSON.stringify(candidates)}

    Return ONLY a JSON object with the "id" of the winner.
    Example: {"id": "12345678"}
  `;

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
            type: Type.OBJECT,
            properties: {
                id: { type: Type.STRING }
            }
        }
      }
    });

    const result = JSON.parse(response.text || "{}");
    return result.id || null;

  } catch (error) {
    console.warn("Gemini Product Selection Failed:", error);
    // Fallback: Just return the first one (which is usually the highest orders due to API sort)
    return candidates[0].id; 
  }
};

/**
 * Translates Hebrew text to English for Search Optimization.
 */
export const translateToEnglish = async (text: string): Promise<string> => {
  // Check for Hebrew characters
  if (!/[\u0590-\u05FF]/.test(text)) return text;

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash-lite',
      contents: `Translate the following search term from Hebrew to English. Return ONLY the English translation without quotes or explanations: "${text}"`
    });
    return response.text?.trim() || text;
  } catch (error) {
    console.warn("Translation failed:", error);
    return text; // Fallback to original
  }
};

/**
 * Uses Gemini 2.5 Flash with Google Search Grounding.
 */
export const getSearchContext = async (query: string): Promise<string> => {
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: `Find key selling points, recent user review sentiment, and general price range for: ${query}. Focus on details relevant to Israeli consumers if possible. Keep it brief.`,
      config: {
        tools: [{ googleSearch: {} }],
      },
    });
    
    return response.text || "";
  } catch (error) {
    console.warn("Search Grounding Failed:", error);
    return "";
  }
};

/**
 * Uses Gemini 2.5 Flash for image analysis (Balance of cost/performance).
 */
export const analyzeProductImage = async (base64Image: string, mimeType: string): Promise<Partial<ProductData>> => {
  const prompt = "Analyze this product image. Extract the likely product title, a brief description, and estimated price range.";
  
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: {
        parts: [
          { inlineData: { mimeType, data: base64Image } },
          { text: prompt }
        ]
      },
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            description: { type: Type.STRING },
            estimatedPrice: { type: Type.STRING },
            keywords: { type: Type.ARRAY, items: { type: Type.STRING } }
          }
        }
      }
    });

    const result = JSON.parse(response.text || "{}");
    return {
        title: result.title || "Unknown Product",
        description: result.description || "",
        price: result.estimatedPrice || "",
        features: result.keywords || []
    };

  } catch (error) {
    console.error("Image Analysis Failed:", error);
    throw new Error("Could not analyze image. Try another photo.");
  }
};

/**
 * Uses Gemini 2.5 Flash Lite for low-latency text rephrasing (Cheapest).
 */
export const fastRephrase = async (currentText: string, mode: 'shorter' | 'hype' | 'urgent'): Promise<string> => {
  try {
    const instructions = {
      shorter: "Make this Telegram post significantly shorter and more concise (in Hebrew). Keep the CTA.",
      hype: "Add more excitement, emojis, and marketing hype to this post (in Hebrew)! Make it irresistible.",
      urgent: "Make this post sound like a limited-time flash sale (in Hebrew). Add urgency."
    };

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash-lite',
      contents: `Original Post:\n${currentText}\n\nTask: ${instructions[mode]}\nReturn ONLY the updated post text in Hebrew.`
    });

    return response.text || currentText;
  } catch (error) {
    console.warn("Fast Rephrase Failed:", error);
    return currentText;
  }
};

/**
 * Uses Gemini 2.5 Flash for copywriting (Cost effective).
 */
export const generateAffiliateCopy = async (product: ProductData): Promise<string> => {
  const customInstructionText = product.customInstructions 
    ? `\nIMPORTANT USER INSTRUCTION: ${product.customInstructions}\n` 
    : "";

  const searchContextText = product.searchContext
    ? `\nREAL-TIME MARKET DATA (Use this to add authority/facts): ${product.searchContext}\n`
    : "";

  const prompt = `
    You are an expert, persuasive **Affiliate Copywriter** and product curator known for writing short, impactful, and high-conversion Telegram posts for an **Israeli audience**. 
    
    Instructions:
    1. Analyze the product data below.
    2. Write a Telegram post caption strictly in **Hebrew** (עברית).
    3. Write with a friendly, slightly urgent tone, focusing entirely on **customer benefits** and **solving a problem**.
    4. Always use two relevant, eye-catching emojis per post.
    5. The structure must be optimized for mobile readability (short paragraphs, bullet points if needed).
    6. Do NOT include the URL in the body text, only at the end in the CTA.
    7. End with a clear Call to Action (CTA) in this specific format:
       [🛒 לבדיקת מחיר ורכישה](${product.affiliateLink})
    ${customInstructionText}

    Product Data:
    Title: ${product.title}
    Price: ${product.price} (Original: ${product.originalPrice || 'N/A'})
    Platform: ${product.platform}
    Features: ${product.features.join(', ')}
    Description: ${product.description.substring(0, 500)}...
    ${searchContextText}
  `;

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
      config: {
        temperature: 0.8,
      }
    });

    return response.text || "Failed to generate content (Model returned empty response).";
  } catch (error) {
    console.error("Gemini API Error:", error);
    throw new Error("Failed to generate affiliate copy. Please check your API key and connection.");
  }
};