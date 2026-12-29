
const matchesContainer = document.getElementById("matches-container");
const liveCount = document.getElementById("live-count");

const playerModal = document.getElementById("player-modal");
const videoPlayer = document.getElementById("video-player");
const playerTitle = document.getElementById("player-title");
const playerMessage = document.getElementById("player-message");

let hls = null;
let currentChannels = [];
let selectedMatchId = null;

// --------------------------
// CHANNEL SELECTOR
// --------------------------

const channelContainer = document.createElement("div");
channelContainer.id = "channel-container";

channelContainer.style.cssText =
  "display:flex;flex-wrap:wrap;gap:10px;margin:12px 0;padding:12px;";

if (videoPlayer.parentElement) {
  videoPlayer.parentElement.insertBefore(
    channelContainer,
    videoPlayer
  );
}

// --------------------------
// LOAD LIVE MATCHES
// --------------------------

async function loadLiveMatches() {
  try {
    const response = await fetch(
      "/.netlify/functions/live"
    );

    if (!response.ok) {
      throw new Error("Unable to load matches");
    }

    const result = await response.json();

    if (result.success === false) {
      throw new Error(result.message || "API request failed");
    }

    const matches = extractMatches(result);

    liveCount.textContent = `${matches.length} LIVE`;

    if (!matches.length) {
      matchesContainer.innerHTML = `
        <div class="empty-state">
          <h3>No live matches currently</h3>
          <p>Check back when live sports are available.</p>
        </div>
      `;
      return;
    }

    matchesContainer.innerHTML = matches
      .map(createMatchCard)
      .join("");

  } catch (error) {
    console.error("Live matches error:", error);

    matchesContainer.innerHTML = `
      <div class="error-state">
        <h3>Unable to load live matches</h3>
        <p>Please try again later.</p>
      </div>
    `;
  }
}

// --------------------------
// EXTRACT MATCHES
// --------------------------

function extractMatches(data) {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data.matches)) return data.matches;
  if (Array.isArray(data.data?.matches)) return data.data.matches;
  if (Array.isArray(data.items)) return data.items;

  return [];
}

// --------------------------
// MATCH CARD
// --------------------------

function createMatchCard(match) {
  const id = match.id;

  const home = match.home?.name || "Home Team";
  const away = match.away?.name || "Away Team";

  const homeLogo = match.home?.logo || "";
  const awayLogo = match.away?.logo || "";

  const league =
    typeof match.league === "string"
      ? match.league
      : match.league?.name || "Live Football";

  const homeScore = match.home?.score ?? 0;
  const awayScore = match.away?.score ?? 0;

  const minute =
    match.state?.detail ||
    match.state?.shortDetail ||
    match.state?.clock ||
    "LIVE";

  return `
    <div class="match-card">

      <div class="match-top">
        <span class="match-league">
          ${escapeHTML(league)}
        </span>

        <span class="live-badge">● LIVE</span>
      </div>

      <div class="match-teams">

        <div class="team">
          ${
            homeLogo
              ? `<img src="${escapeHTML(homeLogo)}" alt="">`
              : ""
          }

          <div class="team-name">
            ${escapeHTML(home)}
          </div>
        </div>

        <div class="match-score">
          <strong>${escapeHTML(homeScore)}</strong>
          :
          <strong>${escapeHTML(awayScore)}</strong>
        </div>

        <div class="team">
          ${
            awayLogo
              ? `<img src="${escapeHTML(awayLogo)}" alt="">`
              : ""
          }

          <div class="team-name">
            ${escapeHTML(away)}
          </div>
        </div>

      </div>

      <div class="match-bottom">
        <span>${escapeHTML(minute)}</span>

        <button
          class="watch-match"
          data-match-id="${escapeHTML(id)}"
          data-home="${escapeHTML(home)}"
          data-away="${escapeHTML(away)}"
        >
          ▶ WATCH LIVE
        </button>
      </div>

    </div>
  `;
}

// --------------------------
// MATCH BUTTON EVENTS
// --------------------------

matchesContainer.addEventListener("click", function(event) {
  const button = event.target.closest(".watch-match");

  if (!button) return;

  watchMatch(
    button.dataset.matchId,
    button.dataset.home,
    button.dataset.away
  );
});

// --------------------------
// LOAD MATCH STREAMS
// --------------------------

async function watchMatch(id, home, away) {
  selectedMatchId = id;

  const title = `${home} vs ${away}`;

  playerModal.classList.add("active");
  playerTitle.textContent = title;

  playerMessage.style.display = "flex";
  playerMessage.textContent = "Loading available channels...";

  channelContainer.innerHTML = "";
  currentChannels = [];

  stopPlayer();

  try {
    const streamURL =
      `/.netlify/functions/stream?id=${encodeURIComponent(id)}` +
      `&home=${encodeURIComponent(home)}` +
      `&away=${encodeURIComponent(away)}`;

    const response = await fetch(streamURL);

    const result = await response.json();

    if (selectedMatchId !== id) return;

    if (!response.ok || !result.success) {
      throw new Error(
        result.message ||
        result.error ||
        "Unable to load streams"
      );
    }

    if (!result.available || !Array.isArray(result.channels)) {
      throw new Error("No streams available for this match");
    }

    currentChannels = result.channels.filter(
      channel =>
        channel.stream &&
        channel.alive !== false
    );

    if (!currentChannels.length) {
      throw new Error("No active channels available");
    }

    playerMessage.style.display = "none";

    renderChannels();

    selectChannel(0);

  } catch (error) {
    console.error("Stream error:", error);

    playerMessage.style.display = "flex";
    playerMessage.textContent =
      error.message || "Unable to load stream";
  }
}

// --------------------------
// DISPLAY CHANNELS
// --------------------------

function renderChannels() {
  channelContainer.innerHTML = `
    <div style="width:100%;color:white;font-weight:bold;">
      AVAILABLE CHANNELS
    </div>

    ${currentChannels.map((channel, index) => `
      <button
        class="stream-channel"
        data-channel-index="${index}"
        type="button"
      >
        ${escapeHTML(channel.name || `Channel ${index + 1}`)}
        ${channel.alive ? " ● LIVE" : ""}
      </button>
    `).join("")}
  `;

  channelContainer
    .querySelectorAll(".stream-channel")
    .forEach(button => {
      button.addEventListener("click", function() {
        selectChannel(
          Number(this.dataset.channelIndex)
        );
      });
    });
}

// --------------------------
// SELECT CHANNEL
// --------------------------

function selectChannel(index) {
  const channel = currentChannels[index];

  if (!channel || !channel.stream) return;

  stopPlayer();

  channelContainer
    .querySelectorAll(".stream-channel")
    .forEach((button, buttonIndex) => {
      button.style.borderColor =
        buttonIndex === index ? "#e50914" : "#444";
    });

  playerMessage.style.display = "flex";
  playerMessage.textContent = "Connecting to channel...";

  playStream(channel.stream);
}

// --------------------------
// VIDEO PLAYER
// --------------------------

function playStream(url) {
  if (videoPlayer.canPlayType("application/vnd.apple.mpegurl")) {
    videoPlayer.src = url;

    videoPlayer.play()
      .then(() => {
        playerMessage.style.display = "none";
      })
      .catch(error => {
        console.error("Playback error:", error);
        showPlayerError(
          "Unable to start playback. Try another channel."
        );
      });

  } else if (window.Hls && Hls.isSupported()) {
    hls = new Hls({
      enableWorker: true,
      lowLatencyMode: true
    });

    hls.loadSource(url);
    hls.attachMedia(videoPlayer);

    hls.on(Hls.Events.MANIFEST_PARSED, () => {
      videoPlayer.play()
        .then(() => {
          playerMessage.style.display = "none";
        })
        .catch(error => {
          console.error(error);
          showPlayerError(
            "Playback could not start. Try another channel."
          );
        });
    });

    hls.on(Hls.Events.ERROR, (event, data) => {
      if (data.fatal) {
        console.error("HLS error:", data);

        showPlayerError(
          "Stream playback failed. Try another channel."
        );

        stopPlayer();
      }
    });

  } else {
    showPlayerError(
      "Your browser does not support this stream."
    );
  }
}

function showPlayerError(message) {
  playerMessage.style.display = "flex";
  playerMessage.textContent = message;
}

// --------------------------
// CLOSE PLAYER
// --------------------------

document.getElementById("close-player")
  .addEventListener("click", closePlayer);

playerModal.addEventListener("click", function(event) {
  if (event.target === playerModal) {
    closePlayer();
  }
});

function closePlayer() {
  selectedMatchId = null;

  playerModal.classList.remove("active");

  channelContainer.innerHTML = "";
  currentChannels = [];

  stopPlayer();
}

function stopPlayer() {
  videoPlayer.pause();
  videoPlayer.removeAttribute("src");
  videoPlayer.load();

  if (hls) {
    hls.destroy();
    hls = null;
  }
}

// --------------------------
// SECURITY
// --------------------------

function escapeHTML(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

// --------------------------
// AUTO REFRESH
// --------------------------

loadLiveMatches();

setInterval(loadLiveMatches, 30000);
