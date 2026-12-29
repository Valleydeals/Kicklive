
exports.handler = async function (event) {
  const API_KEY = process.env.BERA_API_KEY;
  const params = event.queryStringParameters || {};

  const matchId = params.id;
  const home = params.home || "";
  const away = params.away || "";

  const responseHeaders = {
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
    "Access-Control-Allow-Origin": "*"
  };

  if (!API_KEY) {
    return {
      statusCode: 500,
      headers: responseHeaders,
      body: JSON.stringify({
        success: false,
        error: "BERA_API_KEY is not configured"
      })
    };
  }

  if (!matchId) {
    return {
      statusCode: 400,
      headers: responseHeaders,
      body: JSON.stringify({
        success: false,
        error: "Match ID is required"
      })
    };
  }

  try {
    const apiURL = new URL(
      `https://api.beratech.loc.cc/api/sports/match/${encodeURIComponent(matchId)}/streams`
    );

    if (home) apiURL.searchParams.set("home", home);
    if (away) apiURL.searchParams.set("away", away);

    const response = await fetch(apiURL.toString(), {
      method: "GET",
      headers: {
        "x-api-key": API_KEY,
        "User-Agent": "KICKLIVE/1.0",
        "Accept": "application/json"
      },
      signal: AbortSignal.timeout(20000)
    });

    const rawBody = await response.text();

    let data;

    try {
      data = JSON.parse(rawBody);
    } catch {
      throw new Error(
        `Beratech returned invalid JSON. HTTP ${response.status}`
      );
    }

    if (!response.ok) {
      return {
        statusCode: response.status,
        headers: responseHeaders,
        body: JSON.stringify({
          success: false,
          error: data.message || data.error || "Beratech API request failed",
          providerResponse: data
        })
      };
    }

    // Preserve the original Beratech response and stream objects.
    return {
      statusCode: 200,
      headers: responseHeaders,
      body: JSON.stringify(data)
    };

  } catch (error) {
    console.error("KICKLIVE stream function error:", error);

    return {
      statusCode: 502,
      headers: responseHeaders,
      body: JSON.stringify({
        success: false,
        error: error.message || "Unable to connect to Beratech"
      })
    };
  }
};
