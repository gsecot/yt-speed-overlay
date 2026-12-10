import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { JSDOM } from "jsdom";
import { describe, expect, it } from "vitest";

const script = readFileSync(
	resolve(import.meta.dirname, "../src/content.js"),
	"utf8",
);

// A fresh window per test, so observers from one run never leak into the next.
function load() {
	const dom = new JSDOM(
		'<div id="movie_player" class="html5-video-player"><video></video></div>',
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
	return { dom, player, video, host, button, pressed, event };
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
});
