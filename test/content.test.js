import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { JSDOM } from "jsdom";
import { describe, expect, it, vi } from "vitest";

const script = readFileSync(
	resolve(import.meta.dirname, "../src/content.js"),
	"utf8",
);

// A fresh window per test, so observers from one run never leak into the next.
function load() {
	const dom = new JSDOM(
		'<div id="movie_player" class="html5-video-player"><video></video></div><input id="search">',
		{ runScripts: "outside-only", pretendToBeVisual: true },
	);
	dom.window.eval(script);
	const { document } = dom.window;
	const player = document.querySelector("#movie_player");
	const video = player.querySelector("video");
	const host = document.querySelector("#yt-speed-overlay-host");
	const button = (label) =>
		[...host.shadowRoot.querySelectorAll("button")].find(
			(b) => b.textContent === label,
		);
	const pressed = () =>
		[...host.shadowRoot.querySelectorAll("button")]
			.filter((b) => b.getAttribute("aria-pressed") === "true")
			.map((b) => b.textContent);
	const event = (name) => new dom.window.Event(name);
	const key = (code, options = {}, target = document.body) => {
		const keydown = new dom.window.KeyboardEvent("keydown", {
			code,
			altKey: true,
			bubbles: true,
			cancelable: true,
			composed: true,
			...options,
		});
		target.dispatchEvent(keydown);
		return keydown;
	};
	return { dom, document, player, video, host, button, pressed, event, key };
}

describe("overlay", () => {
	it("adds 1.5x and 2x buttons inside the player, none pressed", () => {
		const { player, host, pressed } = load();
		expect(host.parentElement).toBe(player);
		expect(
			[...host.shadowRoot.querySelectorAll("button")].map((b) => b.textContent),
		).toEqual(["1.5x", "2x"]);
		expect(pressed()).toEqual([]);
	});

	it("toggles a speed on and back to normal", () => {
		const { video, button, pressed } = load();
		button("2x").click();
		expect(video.playbackRate).toBe(2);
		expect(pressed()).toEqual(["2x"]);
		button("2x").click();
		expect(video.playbackRate).toBe(1);
		expect(pressed()).toEqual([]);
	});

	it("switches straight from one speed to the other", () => {
		const { video, button, pressed } = load();
		button("1.5x").click();
		button("2x").click();
		expect(video.playbackRate).toBe(2);
		expect(pressed()).toEqual(["2x"]);
	});

	it("keeps clicks on the buttons from reaching the player", () => {
		const { player, button } = load();
		let reached = false;
		player.addEventListener("click", () => {
			reached = true;
		});
		button("1.5x").click();
		expect(reached).toBe(false);
	});

	it("resets the buttons when a new video starts", () => {
		const { video, button, pressed, event } = load();
		button("2x").click();
		video.dispatchEvent(event("loadstart"));
		expect(pressed()).toEqual([]);
	});

	it("follows speed changes made from YouTube's own menu", () => {
		const { video, pressed, event } = load();
		video.playbackRate = 1.5;
		video.dispatchEvent(event("ratechange"));
		expect(pressed()).toEqual(["1.5x"]);
		video.playbackRate = 1.25;
		video.dispatchEvent(event("ratechange"));
		expect(pressed()).toEqual([]);
	});

	it("fades out with the player's controls", async () => {
		const { player, host } = load();
		expect(host.dataset.hidden).toBe("false");
		player.classList.add("ytp-autohide");
		await Promise.resolve();
		expect(host.dataset.hidden).toBe("true");
	});

	it("toggles the speeds with Alt+1 and Alt+2", () => {
		const { video, pressed, key } = load();
		expect(key("Digit2").defaultPrevented).toBe(true);
		expect(video.playbackRate).toBe(2);
		key("Digit1");
		expect(pressed()).toEqual(["1.5x"]);
		key("Digit1");
		expect(video.playbackRate).toBe(1);
		expect(pressed()).toEqual([]);
	});

	it("leaves other key combinations and typing alone", () => {
		const { document, video, key } = load();
		expect(key("Digit2", { altKey: false }).defaultPrevented).toBe(false);
		// AltGr arrives as Ctrl+Alt on Windows.
		key("Digit2", { ctrlKey: true });
		key("Digit2", { shiftKey: true });
		key("Digit3");
		key("Digit2", {}, document.querySelector("#search"));
		expect(video.playbackRate).toBe(1);
	});

	it("shows the hidden buttons for a moment after a shortcut", () => {
		vi.useFakeTimers();
		try {
			const { host, key } = load();
			key("Digit2");
			expect(host.dataset.flash).toBe("true");
			vi.advanceTimersByTime(1500);
			expect(host.dataset.flash).toBe("false");
		} finally {
			vi.useRealTimers();
		}
	});

	it("ignores shortcuts while the player is hidden, as on Shorts", () => {
		const { player, video, key } = load();
		player.checkVisibility = () => false;
		expect(key("Digit2").defaultPrevented).toBe(false);
		expect(video.playbackRate).toBe(1);
	});
});

// The layout YouTube uses for Shorts: the Short's own player, its controls in a
// sibling layer, and the regular player left in the page, hidden.
function loadShorts() {
	const dom = new JSDOM(
		`<div id="movie_player"><video></video></div>
		<div id="player-container">
			<div class="ytdReelVideoRendererPlayerControls"></div>
			<div id="shorts-player"><video></video></div>
		</div>`,
		{ runScripts: "outside-only", pretendToBeVisual: true },
	);
	const { document } = dom.window;
	const movie = document.querySelector("#movie_player");
	movie.checkVisibility = () => false;
	dom.window.eval(script);
	const shorts = document.querySelector("#shorts-player");
	const controls = document.querySelector(
		".ytdReelVideoRendererPlayerControls",
	);
	const host = document.querySelector("#yt-speed-overlay-shorts-host");
	const key = (code) => {
		const keydown = new dom.window.KeyboardEvent("keydown", {
			code,
			altKey: true,
			bubbles: true,
			cancelable: true,
		});
		document.body.dispatchEvent(keydown);
		return keydown;
	};
	return {
		movieVideo: movie.querySelector("video"),
		shorts,
		shortsVideo: shorts.querySelector("video"),
		controls,
		host,
		buttons: () =>
			[...host.shadowRoot.querySelectorAll("button")].map((b) => b.textContent),
		key,
	};
}

describe("Shorts", () => {
	it("adds a single 2x button to the Short's player", () => {
		const { shorts, host, buttons } = loadShorts();
		expect(host.parentElement).toBe(shorts);
		expect(buttons()).toEqual(["2x"]);
	});

	it("toggles the Short with Alt+2 and leaves the hidden player alone", () => {
		const { shortsVideo, movieVideo, key } = loadShorts();
		key("Digit2");
		expect(shortsVideo.playbackRate).toBe(2);
		expect(movieVideo.playbackRate).toBe(1);
	});

	it("ignores Alt+1, which has no button on Shorts", () => {
		const { shortsVideo, movieVideo, key } = loadShorts();
		expect(key("Digit1").defaultPrevented).toBe(false);
		expect(shortsVideo.playbackRate).toBe(1);
		expect(movieVideo.playbackRate).toBe(1);
	});

	it("shows and hides with the Short's own controls", async () => {
		const { controls, host } = loadShorts();
		expect(host.dataset.hidden).toBe("true");
		controls.classList.add("ytdReelVideoRendererShowPlayerControls");
		await Promise.resolve();
		expect(host.dataset.hidden).toBe("false");
	});
});
