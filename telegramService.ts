
export const sendToTelegram = async (
  imageUrl: string, 
  caption: string, 
  chatId: string,
  botToken: string
): Promise<boolean> => {
  if (!botToken) {
      throw new Error("Telegram Bot Token is missing in settings.");
  }

  const url = `https://api.telegram.org/bot${botToken}/sendPhoto`;
  
  // Convert Gemini's Markdown to Telegram-friendly HTML
  const htmlCaption = markdownToHtml(caption);

  const formData = new FormData();
  formData.append('chat_id', chatId);
  formData.append('photo', imageUrl);
  formData.append('caption', htmlCaption);
  formData.append('parse_mode', 'HTML');

  try {
    const response = await fetch(url, {
      method: 'POST',
      body: formData
    });
    
    const result = await response.json();
    if (!result.ok) {
        console.error("Telegram API Error:", result);
        throw new Error(`Telegram Error: ${result.description}`);
    }
    return true;
  } catch (error) {
    console.error("Telegram Send Error:", error);
    throw error;
  }
};

/**
 * Converts basic Markdown (Bold **text**, Links [text](url)) to Telegram HTML.
 * Escapes special HTML characters to prevent parsing errors.
 */
function markdownToHtml(text: string): string {
  if (!text) return "";

  // 1. Escape HTML special characters (&, <, >)
  // We do this first so that the actual <tags> we generate later aren't escaped.
  let html = text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

  // 2. Convert Bold: **text** -> <b>text</b>
  // Non-greedy match for content between double asterisks
  html = html.replace(/\*\*(.*?)\*\*/g, '<b>$1</b>');

  // 3. Convert Links: [text](url) -> <a href="url">text</a>
  // This Regex handles the standard markdown link format used by the AI
  html = html.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>');

  return html;
}
