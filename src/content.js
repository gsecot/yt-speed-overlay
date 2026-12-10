(() => {
	const NORMAL_RATE = 1;
	/** How long a keyboard shortcut shows the buttons while the controls are hidden. */
	const FLASH_MS = 1200;

	// Alt+1 toggles 1.5x and Alt+2 toggles 2x (Option on a Mac). YouTube uses
	// plain digits to seek, and Shift+digit types a digit on layouts such as
	// AZERTY, so Alt is the modifier left free. event.code names the physical key,
	// so the shortcut is the same on every keyboard layout.
	const SHORTCUTS = new Map([
		["Digit1", 1.5],
		["Digit2", 2],
	]);
	const IS_MAC = /Mac/.test(navigator.platform);
	const MODIFIER = IS_MAC ? "⌥" : "Alt+";

	/**
	 * The two players the overlay knows. Regular videos (and embeds) play in
	 * #movie_player; Shorts play in a separate #shorts-player, while #movie_player
	 * stays in the page, hidden.
	 */
	const PLAYERS = [
		{
			hostId: "yt-speed-overlay-host",
			selector: "#movie_player",
			rates: [1.5, 2],
			position: "top: 50px; right: 50px;",
			// The player hides its own controls by adding ytp-autohide to itself.
			controls: (player) => player,
			controlsHidden: (player) =>
				player.classList.contains("ytp-autohide") &&
				!player.classList.contains("ytp-touch-mode"),
		},
		{
			hostId: "yt-speed-overlay-shorts-host",
			selector: "#shorts-player",
			rates: [2],
			// Right under the Short's own top controls: a row of 48px buttons, 16px
			// from the top and from the right edge of the player.
			position: "top: 72px; right: 16px;",
			// A Short's top controls live outside the player, in a sibling layer
			// that gets a "show" class while the pointer is over the Short. Without
			// that layer (YouTube renamed it, say), the button simply stays visible.
			controls: (player) =>
				player
					.closest("#player-container")
					?.querySelector(".ytdReelVideoRendererPlayerControls") ?? null,
			controlsHidden: (_player, controls) =>
				!controls.classList.contains("ytdReelVideoRendererShowPlayerControls"),
		},
	];

	function style(position) {
		return `
    :host {
      all: initial;
      position: absolute;
      ${position}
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
	}

	function label(rate) {
		return `${rate}x`;
	}

	function shortcutFor(rate) {
		for (const [code, shortcutRate] of SHORTCUTS)
			if (shortcutRate === rate) return `${MODIFIER}${code.slice(-1)}`;
		return "";
	}

	/** One set of buttons, bound to one kind of player. */
	function createOverlay(config) {
		/**
		 * The rate the overlay is currently forcing, or NORMAL_RATE when off. Only
		 * one rate can be active at a time. It is never persisted, so every new
		 * video starts at normal speed.
		 */
		let activeRate = NORMAL_RATE;
		let host = null;
		/** @type {Map<number, HTMLButtonElement>} */
		const buttons = new Map();
		let player = null;
		let video = null;
		let controls = null;
		let autohideObserver = null;
		let flashTimer = 0;

		function build() {
			const el = document.createElement("div");
			el.id = config.hostId;
			// Shadow DOM keeps YouTube's own stylesheets from reaching the buttons.
			const shadow = el.attachShadow({ mode: "open" });

			const css = document.createElement("style");
			css.textContent = style(config.position);
			shadow.append(css);

			for (const rate of config.rates) {
				const button = document.createElement("button");
				button.type = "button";
				button.textContent = label(rate);
				button.addEventListener("click", (event) => {
					event.stopPropagation();
					// Clicking the active rate goes back to normal; clicking the other one
					// switches to it, which turns the first off.
					toggle(rate);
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
				const shortcut = shortcutFor(rate);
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

		function toggle(rate) {
			setRate(activeRate === rate ? NORMAL_RATE : rate);
		}

		/** Keep the buttons in sync when the speed is changed from YouTube's own menu. */
		function syncFromVideo() {
			const next = config.rates.includes(video.playbackRate)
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

		/** Mirror the player's own controls autohide. */
		function watchAutohide() {
			autohideObserver?.disconnect();
			autohideObserver = null;
			controls = config.controls(player);
			if (!controls) {
				host.dataset.hidden = "false";
				return;
			}

			const sync = () => {
				host.dataset.hidden = String(config.controlsHidden(player, controls));
			};

			autohideObserver = new MutationObserver(sync);
			autohideObserver.observe(controls, {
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
					player.contains(video) &&
					// YouTube moves the Shorts player from one Short to the next, and
					// each Short has its own controls layer.
					config.controls(player) === controls,
			);
		}

		function attach() {
			// The observer below fires constantly on YouTube; bail out before touching
			// the DOM whenever the overlay is already where it belongs.
			if (isAttached()) return true;

			const nextPlayer = document.querySelector(config.selector);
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
			if (!host) host = build();

			// Living inside the player is what keeps the buttons visible in fullscreen.
			if (host.parentElement !== player) player.appendChild(host);
			watchAutohide();

			syncFromVideo();
			render();
			return true;
		}

		/** The player is on screen: not a hidden #movie_player behind a Short. */
		function isVisible() {
			return attach() && player.checkVisibility?.() !== false;
		}

		/** Shows the buttons for a moment, so a shortcut used while they are hidden still gives feedback. */
		function flash() {
			host.dataset.flash = "true";
			clearTimeout(flashTimer);
			flashTimer = setTimeout(() => {
				host.dataset.flash = "false";
			}, FLASH_MS);
		}

		return { rates: config.rates, attach, isVisible, toggle, flash };
	}

	const overlays = PLAYERS.map(createOverlay);

	function attachAll() {
		for (const overlay of overlays) overlay.attach();
	}

	// The players are built after the document is ready and survive SPA
	// navigation, so watch for them rather than assuming they exist now.
	let scheduled = false;
	function scheduleAttach() {
		if (scheduled) return;
		scheduled = true;
		requestAnimationFrame(() => {
			scheduled = false;
			attachAll();
		});
	}

	const treeObserver = new MutationObserver(scheduleAttach);
	treeObserver.observe(document.documentElement, {
		childList: true,
		subtree: true,
	});

	document.addEventListener("yt-navigate-finish", scheduleAttach);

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
			const rate = SHORTCUTS.get(event.code);
			// AltGr reports as Ctrl+Alt on Windows; leave it to type characters.
			if (
				rate === undefined ||
				!event.altKey ||
				event.ctrlKey ||
				event.metaKey ||
				event.shiftKey ||
				event.repeat ||
				isTyping(event)
			)
				return;
			// Only the player on screen, and only a rate it offers: Shorts have 2x
			// alone, and a hidden player's video must never change speed.
			const overlay = overlays.find(
				(candidate) => candidate.rates.includes(rate) && candidate.isVisible(),
			);
			if (!overlay) return;
			event.preventDefault();
			event.stopPropagation();
			overlay.toggle(rate);
			overlay.flash();
		},
		true,
	);

	attachAll();
})();
