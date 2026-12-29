
exports.handler = async function (event) {
  const API_KEY = process.env.BERA_API_KEY;
  const params = event.queryStringParameters || {};

  const matchId = params.id;
  const home = params.home || "";
  const away = params.away || "";

  if (!API_KEY) {
    return {
      statusCode: 500,
      body: JSON.stringify({
        error: "BERA_API_KEY is not configured"
      })
    };
  }

  if (!matchId) {
    return {
      statusCode: 400,
      body: JSON.stringify({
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
      }
    });

    const data = await response.json();

    return {
      statusCode: response.status,
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "no-store"
      },
      body: JSON.stringify(data)
    };

  } catch (error) {
    return {
      statusCode: 500,
      body: JSON.stringify({
        error: error.message
      })
    };
  }
};
