
import { ProductData } from "../types";
import { selectBestProductFromList, translateToEnglish } from "./geminiService";

const OFFICIAL_API_HOST = "https://api-sg.aliexpress.com/sync";

// --- HELPERS ---

const extractProductId = (url: string): string | null => {
  // 1. Try standard /item/123.html pattern
  let match = url.match(/\/item\/(\d+)\.html/);
  if (match) return match[1];

  // 2. Try query params like ?id=123 or &id=123 or productId=123
  match = url.match(/[?&](?:id|productId)=(\d+)/);
  if (match) return match[1];

  // 3. Fallback: Look for any sequence of 11+ digits (AliExpress IDs are usually long)
  match = url.match(/(\d{11,})/);
  if (match) return match[1];
  
  // 4. If input is JUST numbers, assume it is the ID
  if (/^\d+$/.test(url.trim())) return url.trim();

  return null;
};

// --- SECURITY: HMAC-SHA256 SIGNATURE ---
async function signOfficialRequest(params: Record<string, string>, appSecret: string): Promise<string> {
    const keys = Object.keys(params).sort();
    let str = "";
    keys.forEach(key => {
        str += key + params[key];
    });
    
    const encoder = new TextEncoder();
    const keyData = encoder.encode(appSecret);
    const msgData = encoder.encode(str);

    const cryptoKey = await crypto.subtle.importKey(
        "raw", keyData, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]
    );
    
    const signature = await crypto.subtle.sign("HMAC", cryptoKey, msgData);
    const hashArray = Array.from(new Uint8Array(signature));
    const hashHex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
    return hashHex.toUpperCase();
}

/**
 * Generic Executor for AliExpress API
 */
async function callAliExpressApi(
    method: string,
    params: Record<string, string>,
    appKey: string,
    appSecret: string,
    retryCount: number = 0
): Promise<any> {
    
    // Safety check for empty keys
    if (!appKey || !appSecret || appKey.trim() === '' || appSecret.trim() === '') {
        throw new Error("AliExpress App Key or Secret is missing. Please check Settings.");
    }

    const cleanAppKey = appKey.trim();
    const cleanAppSecret = appSecret.trim();

    // Current time in YYYY-MM-DD HH:MM:SS format (UTC)
    const timestamp = new Date().toISOString().replace('T', ' ').split('.')[0];
    
    const requestParams: Record<string, string> = {
        'method': method,
        'app_key': cleanAppKey,
        'sign_method': 'sha256',
        'timestamp': timestamp,
        'format': 'json',
        'v': '2.0',
        ...params
    };

    const sign = await signOfficialRequest(requestParams, cleanAppSecret);
    requestParams['sign'] = sign;

    const formData = new URLSearchParams();
    Object.entries(requestParams).forEach(([k, v]) => formData.append(k, v));

    try {
        const response = await fetch(OFFICIAL_API_HOST, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=utf-8' },
            body: formData
        });

        const data = await response.json();
        
        if (data.error_response) {
            const code = data.error_response.code;
            const msg = data.error_response.msg;
            
            // Check for Rate Limit / Frequency errors
            const isRateLimit = code === 'ApiCallLimit' || String(msg).toLowerCase().includes('frequency');

            if (isRateLimit && retryCount < 3) {
                const delay = 2000 * (retryCount + 1); // 2s, 4s, 6s
                console.warn(`AliExpress API Rate Limit (${code}). Retrying in ${delay}ms... (Attempt ${retryCount + 1}/3)`);
                await new Promise(resolve => setTimeout(resolve, delay));
                return callAliExpressApi(method, params, cleanAppKey, cleanAppSecret, retryCount + 1);
            }

            console.error("AliExpress API Error Details:", data.error_response);
            throw new Error(`AliExpress API Error: ${msg} (Code: ${code})`);
        }

        return data;
    } catch (error) {
        console.error("AliExpress API Fetch Error:", error);
        throw error;
    }
}

/**
 * Generates an official s.click affiliate link
 */
async function generateOfficialLink(
    cleanUrl: string, 
    appKey: string, 
    appSecret: string, 
    trackingId: string
): Promise<string> {
    
    console.log(`Generating Link via API for: ${cleanUrl} (TrackingID: ${trackingId})`);

    const response = await callAliExpressApi(
        'aliexpress.affiliate.link.generate',
        {
            'promotion_link_type': '0',
            'source_values': cleanUrl,
            'tracking_id': trackingId
        },
        appKey,
        appSecret
    );

    const result = response.aliexpress_affiliate_link_generate_response?.resp_result?.result;
    const promoLinks = result?.promotion_links?.promotion_link;
    
    if (!promoLinks || promoLinks.length === 0) {
        // RETRY LOGIC: If custom tracking ID failed, try 'default'
        // Many users have 'default' enabled but their custom ID pending or incorrect.
        if (trackingId !== 'default') {
             console.warn(`Tracking ID '${trackingId}' returned no links. Retrying with 'default'...`);
             return generateOfficialLink(cleanUrl, appKey, appSecret, 'default');
        }

        console.warn("API returned success but no links.", result);
        throw new Error("Link generation returned empty. Please check your Affiliate ID or App Key permissions.");
    }
    
    return promoLinks[0].promotion_link;
}

/**
 * Main Product Fetcher
 */
export const fetchProductDetails = async (
    input: string, 
    affiliateId: string, 
    affiliateTrace: string, 
    useDeepScan: boolean = true,
    strictMode: boolean = false,
    appKey?: string,
    appSecret?: string
): Promise<ProductData> => {
    
    if (!appKey || !appSecret) {
        throw new Error("Missing App Key/Secret. Please set them in Settings.");
    }

    // 1. Detect ID
    const productId = extractProductId(input);
    const isUrl = input.includes("http") || input.includes("aliexpress.com");

    if (isUrl && !productId) {
        // User pasted a URL but we couldn't find an ID (likely a shortened link like s.click or a.aliexpress)
        throw new Error("Could not find Product ID in link. Please use the full 'aliexpress.com/item/...' link.");
    }

    // 2. Search Term Optimization (Hebrew -> English)
    let searchKeyword = input;
    if (!productId && !isUrl) {
        // If it's a manual text search, try to translate Hebrew to English for better API results
        searchKeyword = await translateToEnglish(input);
    }

    // 3. Prepare Base Search Params
    const baseParams: Record<string, string> = {
        'sort': 'LAST_VOLUME_DESC',
        'page_no': '1',
        'page_size': useDeepScan ? '40' : '20',
        'platform_product_type': 'ALL' // Broaden search to all types
    };

    if (productId) {
        baseParams['product_ids'] = productId;
    } else {
        baseParams['keywords'] = searchKeyword;
    }
    
    // NOTE: We deliberately DO NOT send 'tracking_id' during the search phase.
    // It is not required for finding products and can cause empty results if the ID is strictly validated.
    // We only use 'tracking_id' in step 6 (Link Generation).

    // 4. Attempt 1: Localized Search (Israel)
    let productsList = [];
    try {
        const responseIL = await callAliExpressApi(
            'aliexpress.affiliate.product.query',
            {
                ...baseParams,
                'target_currency': 'ILS',
                'ship_to_country': 'IL',
            },
            appKey,
            appSecret
        );
        productsList = responseIL.aliexpress_affiliate_product_query_response?.resp_result?.result?.products?.product || [];
    } catch (e) {
        console.warn("Localized search failed, trying global...", e);
    }

    // 5. Attempt 2: Global Search (Fallback if IL returned nothing)
    if (productsList.length === 0) {
        console.log("No products found for IL, trying Global search...");
        const responseGlobal = await callAliExpressApi(
            'aliexpress.affiliate.product.query',
            {
                ...baseParams,
                'target_currency': 'USD', 
                // We REMOVE 'ship_to_country' to get all results
            },
            appKey,
            appSecret
        );
        productsList = responseGlobal.aliexpress_affiliate_product_query_response?.resp_result?.result?.products?.product || [];
    }

    if (!productsList || productsList.length === 0) {
        // Debug info for user
        console.log("Debug - Input:", input);
        console.log("Debug - Search Keyword:", searchKeyword);
        console.log("Debug - Base Params:", baseParams);
        throw new Error(`No products found via Official API. (Input: ${productId || searchKeyword})`);
    }

    // 6. Select Best Product
    let selectedProduct = productsList[0];

    // If keyword search, use logic to find best
    if (!productId && productsList.length > 1) {
        const candidates = productsList.map((p: any) => ({
            itemId: p.product_id,
            title: p.product_title,
            orders: p.lastest_volume || 0,
            salePrice: p.sale_price,
            avgRating: p.evaluate_rate ? parseFloat(p.evaluate_rate.replace('%',''))/20 : 0
        }));
        
        let filtered = candidates;
        if (strictMode) {
            // Strict Filtration: At least 500 Orders AND 4.8 Stars
            // Note: avgRating is scaled 0-5. 4.8 = 96% positive feedback.
            filtered = candidates.filter((p: any) => p.orders >= 500 && p.avgRating >= 4.8);
            
            // Safety Fallback: If strict filter removes everything, ensure we return *something* (e.g. 100 orders)
            // to keep the bot running, rather than crashing with "No best product found".
            if (filtered.length === 0) {
                 console.warn("Strict filter (500 orders + 4.8 stars) returned 0 results. Relaxing filter to 100 orders.");
                 filtered = candidates.filter((p: any) => p.orders >= 100);
            }
        }
        
        if (filtered.length > 0) {
             const bestId = await selectBestProductFromList(filtered);
             const found = productsList.find((p: any) => String(p.product_id) === String(bestId));
             if (found) selectedProduct = found;
        }
    }

    // 7. Generate Short Link
    let finalLink = "";
    const cleanSourceUrl = `https://www.aliexpress.com/item/${selectedProduct.product_id}.html`;
    
    // Check if we already have a clean short link
    const existingLink = selectedProduct.promotion_link;
    
    // Check priority:
    // 1. If we have a clean /e/ link from query, use it (saves an API call)
    if (existingLink && existingLink.includes('/e/')) {
         finalLink = existingLink;
    } else {
        // 2. Try to generate a fresh link using the specific Tracking ID
        try {
            finalLink = await generateOfficialLink(cleanSourceUrl, appKey, appSecret, affiliateId || "default");
            
            // LONG LINK FILTER:
            // Check if the link is a short link (s.click or /e/). If not, try again.
            const isShort = finalLink.includes('s.click') || finalLink.includes('/e/');
            if (!isShort) {
                 console.warn("Generated link was LONG. Retrying generation with 'default'...");
                 await new Promise(r => setTimeout(r, 2000)); // Rate limit buffer
                 try {
                    const retryLink = await generateOfficialLink(cleanSourceUrl, appKey, appSecret, "default");
                    // Only accept retry if it's better or valid
                    if (retryLink) finalLink = retryLink;
                 } catch (retryErr) {
                    console.warn("Retry for short link failed. Keeping original.", retryErr);
                 }
            }

        } catch (e: any) {
            console.error("Link Generation Failed:", e);
            
            // 3. Fallback: If generation failed, use the link provided by product.query (if exists)
            // It might be a long link or /s/ link, but it's better than failing.
            if (existingLink) {
                 console.log("Fallback: Using existing promotion link from product query.");
                 finalLink = existingLink;
            } else {
                 // 4. Last resort: Use the plain clean URL (no affiliate commission, but bot works)
                 console.warn("Fallback: Using plain URL (No affiliate commission possible).");
                 finalLink = cleanSourceUrl;
            }
        }
    }

    // 8. Format Data
    return {
        title: selectedProduct.product_title,
        price: `₪${selectedProduct.target_sale_price || selectedProduct.sale_price}`, // Note: might be USD if fallback hit
        originalPrice: selectedProduct.target_original_price ? `₪${selectedProduct.target_original_price}` : undefined,
        description: "Official AliExpress Product",
        imageUrl: selectedProduct.product_main_image_url,
        affiliateLink: finalLink,
        originalLink: selectedProduct.product_detail_url,
        features: [],
        platform: 'AliExpress'
    };
};

export const shortenUrl = async (longUrl: string): Promise<string> => {
    return longUrl; 
}
