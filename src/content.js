(() => {
	const NORMAL_RATE = 1;
	const RATES = [1.5, 2];
	const HOST_ID = "yt-speed-overlay-host";
	/** How long a keyboard shortcut shows the buttons while the controls are hidden. */
	const FLASH_MS = 1200;

	// Alt+1 and Alt+2 (Option on a Mac) toggle the first and second rate. YouTube
	// uses plain digits to seek, and Shift+digit types a digit on layouts such as
	// AZERTY, so Alt is the modifier left free. event.code names the physical key,
	// so the shortcut is the same on every keyboard layout.
	const SHORTCUT_CODES = ["Digit1", "Digit2"];
	const IS_MAC = /Mac/.test(navigator.platform);
	const MODIFIER = IS_MAC ? "⌥" : "Alt+";

	/**
	 * The rate the overlay is currently forcing, or NORMAL_RATE when off. Only one
	 * rate can be active at a time. It is never persisted, so every new video
	 * starts at normal speed.
	 */
	let activeRate = NORMAL_RATE;

	let host = null;
	/** @type {Map<number, HTMLButtonElement>} */
	const buttons = new Map();
	let player = null;
	let video = null;
	let autohideObserver = null;
	let flashTimer = 0;

	const STYLE = `
    :host {
      all: initial;
      position: absolute;
      top: 50px;
      right: 50px;
      z-index: 60;
      display: flex;
      gap: 6px;
      /* Let clicks that miss a button reach the player, so play/pause still works. */
      pointer-events: none;
      transition: opacity 0.2s ease;
    }
    :host([data-hidden="true"]) {
      opacity: 0;
    }
    :host([data-flash="true"]) {
      opacity: 1;
    }
    button {
      pointer-events: auto;
      font: 500 13px/1 "Roboto", "Arial", sans-serif;
      color: #fff;
      background: rgba(0, 0, 0, 0.6);
      border: 1px solid rgba(255, 255, 255, 0.25);
      border-radius: 14px;
      padding: 6px 12px;
      cursor: pointer;
      min-width: 48px;
      text-align: center;
    }
    button:hover {
      background: rgba(0, 0, 0, 0.85);
    }
    button:focus-visible {
      outline: 2px solid #3ea6ff;
      outline-offset: 2px;
    }
    button[data-active="true"] {
      background: #3ea6ff;
      border-color: #3ea6ff;
      color: #0f0f0f;
    }
  `;

	function label(rate) {
		return `${rate}x`;
	}

	function buildOverlay() {
		const el = document.createElement("div");
		el.id = HOST_ID;
		// Shadow DOM keeps YouTube's own stylesheets from reaching the buttons.
		const shadow = el.attachShadow({ mode: "open" });

		const style = document.createElement("style");
		style.textContent = STYLE;
		shadow.append(style);

		for (const rate of RATES) {
			const button = document.createElement("button");
			button.type = "button";
			button.textContent = label(rate);
			button.addEventListener("click", (event) => {
				event.stopPropagation();
				// Clicking the active rate goes back to normal; clicking the other one
				// switches to it, which turns the first off.
				setRate(activeRate === rate ? NORMAL_RATE : rate);
			});
			buttons.set(rate, button);
			shadow.append(button);
		}

		return el;
	}

	function render() {
		for (const [rate, button] of buttons) {
			const isActive = activeRate === rate;
			button.dataset.active = String(isActive);
			const shortcut = `${MODIFIER}${RATES.indexOf(rate) + 1}`;
			button.title = isActive
				? `Back to normal speed (${shortcut})`
				: `Play at ${label(rate)} speed (${shortcut})`;
			button.setAttribute("aria-pressed", String(isActive));
		}
	}

	function setRate(rate) {
		activeRate = rate;
		if (video) video.playbackRate = rate;
		render();
	}

	/** Keep the buttons in sync when the speed is changed from YouTube's own menu. */
	function syncFromVideo() {
		const next = RATES.includes(video.playbackRate)
			? video.playbackRate
			: NORMAL_RATE;
		if (next !== activeRate) {
			activeRate = next;
			render();
		}
	}

	/** A new video (or an ad) starts at normal speed; the buttons must say so. */
	function onLoadStart() {
		if (activeRate !== NORMAL_RATE) {
			activeRate = NORMAL_RATE;
			render();
		}
	}

	/** Mirror the player's own control-bar autohide. */
	function watchAutohide() {
		if (autohideObserver) autohideObserver.disconnect();

		const sync = () => {
			const hidden =
				player.classList.contains("ytp-autohide") &&
				!player.classList.contains("ytp-touch-mode");
			host.dataset.hidden = String(hidden);
		};

		autohideObserver = new MutationObserver(sync);
		autohideObserver.observe(player, {
			attributes: true,
			attributeFilter: ["class"],
		});
		sync();
	}

	function isAttached() {
		return Boolean(
			host?.isConnected &&
				player?.isConnected &&
				video?.isConnected &&
				player.contains(video),
		);
	}

	function attach() {
		// The observer below fires constantly on YouTube; bail out before touching
		// the DOM whenever the overlay is already where it belongs.
		if (isAttached()) return true;

		const nextPlayer = document.querySelector("#movie_player");
		const nextVideo = nextPlayer?.querySelector("video");
		if (!nextPlayer || !nextVideo) return false;

		if (nextVideo !== video) {
			if (video) {
				video.removeEventListener("ratechange", syncFromVideo);
				video.removeEventListener("loadstart", onLoadStart);
			}
			video = nextVideo;
			video.addEventListener("ratechange", syncFromVideo);
			video.addEventListener("loadstart", onLoadStart);
		}

		player = nextPlayer;
		if (!host) host = buildOverlay();

		// Living inside #movie_player is what keeps the buttons visible in fullscreen.
		if (host.parentElement !== player) {
			player.appendChild(host);
			watchAutohide();
		}

		syncFromVideo();
		render();
		return true;
	}

	// The player is built after the document is ready and survives SPA navigation,
	// so watch for it rather than assuming it exists now.
	let scheduled = false;
	function scheduleAttach() {
		if (scheduled) return;
		scheduled = true;
		requestAnimationFrame(() => {
			scheduled = false;
			attach();
		});
	}

	const treeObserver = new MutationObserver(scheduleAttach);
	treeObserver.observe(document.documentElement, {
		childList: true,
		subtree: true,
	});

	document.addEventListener("yt-navigate-finish", scheduleAttach);

	/** Shows the buttons for a moment, so a shortcut used while they are hidden still gives feedback. */
	function flash() {
		host.dataset.flash = "true";
		clearTimeout(flashTimer);
		flashTimer = setTimeout(() => {
			host.dataset.flash = "false";
		}, FLASH_MS);
	}

	function isTyping(event) {
		const target = event.composedPath()[0];
		return (
			target instanceof Element &&
			(target.isContentEditable ||
				target.matches("input, textarea, select, [contenteditable]"))
		);
	}

	// Capture phase, so the shortcut is handled before YouTube's own key handlers.
	window.addEventListener(
		"keydown",
		(event) => {
			const index = SHORTCUT_CODES.indexOf(event.code);
			// AltGr reports as Ctrl+Alt on Windows; leave it to type characters.
			if (
				index === -1 ||
				!event.altKey ||
				event.ctrlKey ||
				event.metaKey ||
				event.shiftKey ||
				event.repeat ||
				isTyping(event) ||
				!attach() ||
				// On Shorts the regular player stays in the page, hidden, while the
				// Short plays in a player of its own: never change a hidden video.
				player.checkVisibility?.() === false
			)
				return;
			event.preventDefault();
			event.stopPropagation();
			const rate = RATES[index];
			setRate(activeRate === rate ? NORMAL_RATE : rate);
			flash();
		},
		true,
	);
	attach();
})();
