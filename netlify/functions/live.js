
exports.handler = async function () {
  const API_KEY = process.env.BERA_API_KEY;

  if (!API_KEY) {
    return {
      statusCode: 500,
      body: JSON.stringify({
        error: "BERA_API_KEY is not configured"
      })
    };
  }

  try {
    const response = await fetch(
      "https://api.beratech.loc.cc/api/sports/live",
      {
        method: "GET",
        headers: {
          "x-api-key": API_KEY,
          "User-Agent": "KICKLIVE/1.0",
          "Accept": "application/json"
        }
      }
    );

    const data = await response.json();

    return {
      statusCode: response.status,
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "public, max-age=20"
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
k
