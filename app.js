
const matchesContainer = document.getElementById("matches-container");
const liveCount = document.getElementById("live-count");

const playerModal = document.getElementById("player-modal");
const videoPlayer = document.getElementById("video-player");
const playerTitle = document.getElementById("player-title");
const playerMessage = document.getElementById("player-message");

let hls = null;
let currentChannels = [];
let selectedMatchId = null;
let selectedMatchHome = "";
let selectedMatchAway = "";

let channelIndex = 0;
let playbackToken = 0;
let playbackTimer = null;
let retryTimer = null;
let isPlaying = false;
let retryDelay = 20000;

// Enable native mobile video controls.
videoPlayer.controls = true;
videoPlayer.playsInline = true;
videoPlayer.setAttribute("playsinline", "");
videoPlayer.setAttribute("webkit-playsinline", "");

// --------------------------
// LOAD LIVE MATCHES
// --------------------------

async function loadLiveMatches() {
  try {
    const response = await fetch("/.netlify/functions/live", {
      cache: "no-store"
    });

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

    matchesContainer.innerHTML = matches.map(createMatchCard).join("");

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
        <span class="match-league">${escapeHTML(league)}</span>
        <span class="live-badge">● LIVE</span>
      </div>

      <div class="match-teams">
        <div class="team">
          ${
            homeLogo
              ? `<img src="${escapeHTML(homeLogo)}" alt="">`
              : ""
          }
          <div class="team-name">${escapeHTML(home)}</div>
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
          <div class="team-name">${escapeHTML(away)}</div>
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
// OPEN MATCH PLAYER
// --------------------------

async function watchMatch(id, home, away) {
  clearTimeout(retryTimer);
  stopPlayback();

  selectedMatchId = id;
  selectedMatchHome = home;
  selectedMatchAway = away;

  currentChannels = [];
  channelIndex = 0;
  isPlaying = false;

  playerModal.classList.add("active");
  playerTitle.textContent = `${home} vs ${away}`;

  showMessage("Searching for a working stream...");

  await fetchAndPlayStreams(id);
}

// --------------------------
// FETCH STREAMS
// --------------------------

async function fetchAndPlayStreams(id) {
  if (selectedMatchId !== id) return;

  showMessage("Searching for a working stream...");

  try {
    const streamURL =
      `/.netlify/functions/stream?id=${encodeURIComponent(id)}` +
      `&home=${encodeURIComponent(selectedMatchHome)}` +
      `&away=${encodeURIComponent(selectedMatchAway)}`;

    const response = await fetch(streamURL, {
      cache: "no-store"
    });

    const result = await response.json();

    if (selectedMatchId !== id) return;

    if (!response.ok || !result.success || !result.available) {
      console.log("No available streams:", result);
      scheduleRetry(id);
      return;
    }

    const returnedStreams = Array.isArray(result.streams)
      ? result.streams
      : Array.isArray(result.channels)
        ? result.channels
        : [];

    currentChannels = returnedStreams.filter(item =>
      (item.url || item.stream) &&
      item.alive !== false
    );

    console.log("Available streams:", currentChannels.length);

    channelIndex = 0;

    if (!currentChannels.length) {
      scheduleRetry(id);
      return;
    }

    tryNextChannel();

  } catch (error) {
    console.error("Stream request error:", error);
    scheduleRetry(id);
  }
}

// --------------------------
// AUTOMATIC CHANNEL SWITCHING
// --------------------------

function tryNextChannel() {
  if (!selectedMatchId) return;

  clearTimeout(playbackTimer);

  if (channelIndex >= currentChannels.length) {
    currentChannels = [];
    channelIndex = 0;

    showMessage("Searching for another working stream...");
    scheduleRetry(selectedMatchId);
    return;
  }

  const channel = currentChannels[channelIndex];
  channelIndex++;

  const token = ++playbackToken;

  stopPlayback();

  showMessage("Connecting to live stream...");

  playbackTimer = setTimeout(() => {
    if (token === playbackToken) {
      console.log("Stream timed out. Switching channel.");
      tryNextChannel();
    }
  }, 25000);

  const streamURL = channel.url || channel.stream;

  playStream(streamURL, token);
}

// --------------------------
// VIDEO PLAYBACK
// --------------------------

function playStream(url, token) {
  videoPlayer.onerror = () => {
    if (token === playbackToken) {
      console.log("Playback failed. Switching channel.");
      tryNextChannel();
    }
  };

  videoPlayer.onplaying = () => {
    if (token !== playbackToken) return;

    clearTimeout(playbackTimer);
    isPlaying = true;
    hideMessage();
  };

  videoPlayer.onwaiting = () => {
    if (token === playbackToken && isPlaying) {
      showMessage("Buffering live stream...");
    }
  };

  videoPlayer.onstalled = () => {
    if (token === playbackToken && isPlaying) {
      showMessage("Reconnecting to live stream...");
    }
  };

  videoPlayer.onended = () => {
    if (token === playbackToken) {
      tryNextChannel();
    }
  };

  if (videoPlayer.canPlayType("application/vnd.apple.mpegurl")) {
    videoPlayer.src = url;

    videoPlayer.play().catch(error => {
      console.error("Native playback error:", error);

      if (token === playbackToken) {
        tryNextChannel();
      }
    });

    return;
  }

  if (window.Hls && Hls.isSupported()) {
    hls = new Hls({
      enableWorker: true,
      lowLatencyMode: true,
      manifestLoadingTimeOut: 12000,
      levelLoadingTimeOut: 12000,
      fragLoadingTimeOut: 15000
    });

    hls.on(Hls.Events.ERROR, (event, data) => {
      if (token !== playbackToken) return;

      if (data.fatal) {
        console.error("Fatal HLS error:", data);
        tryNextChannel();
      }
    });

    hls.loadSource(url);
    hls.attachMedia(videoPlayer);

    hls.on(Hls.Events.MANIFEST_PARSED, () => {
      if (token !== playbackToken) return;

      videoPlayer.play().catch(error => {
        console.error("HLS playback error:", error);

        if (token === playbackToken) {
          tryNextChannel();
        }
      });
    });

    return;
  }

  showMessage("Your browser does not support this stream format.");
}

// --------------------------
// RETRY WHEN NO STREAM EXISTS
// --------------------------

function scheduleRetry(id) {
  if (selectedMatchId !== id) return;

  clearTimeout(retryTimer);

  showMessage("Searching for a working stream...");

  retryTimer = setTimeout(() => {
    if (selectedMatchId === id) {
      fetchAndPlayStreams(id);
    }
  }, retryDelay);
}

// --------------------------
// PLAYER MESSAGES
// --------------------------

function showMessage(message) {
  playerMessage.textContent = message;
  playerMessage.style.display = "flex";
}

function hideMessage() {
  playerMessage.style.display = "none";
}

// --------------------------
// STOP PLAYBACK
// --------------------------

function stopPlayback() {
  clearTimeout(playbackTimer);

  playbackToken++;

  videoPlayer.onplaying = null;
  videoPlayer.onerror = null;
  videoPlayer.onwaiting = null;
  videoPlayer.onstalled = null;
  videoPlayer.onended = null;

  videoPlayer.pause();
  videoPlayer.removeAttribute("src");
  videoPlayer.load();

  if (hls) {
    hls.destroy();
    hls = null;
  }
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
  currentChannels = [];
  isPlaying = false;

  clearTimeout(retryTimer);
  stopPlayback();

  playerModal.classList.remove("active");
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
