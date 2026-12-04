// The demo video for the README: thumbnails off, then an instruction on selected text, then one on a
// box drawn around the table. Recorded with demo-video-kit (a private Playwright + ffmpeg recording
// tool) against the demo page:
//
//   yarn build && yarn demo                     # in this repository; serves http://localhost:5199/
//   node cli.mjs record <this file> --master 1080p   # in demo-video-kit
//   node cli.mjs build  <this file> --targets gif,poster --gif-clip 0:19.4
//   node cli.mjs verify <this file>

/** Drags from one point to another (viewport pixels), moving the drawn cursor with the real one. */
async function drag(k, from, to, ms = 900) {
	const page = k.page;
	await page.evaluate(([x, y]) => window.__cur.move(x, y, 520), from);
	await k.hold(600);
	await page.mouse.move(from[0], from[1]);
	await page.mouse.down();
	const steps = 24;
	for (let i = 1; i <= steps; i++) {
		const x = from[0] + ((to[0] - from[0]) * i) / steps;
		const y = from[1] + ((to[1] - from[1]) * i) / steps;
		await page.mouse.move(x, y);
		await page.evaluate(([a, b]) => window.__cur.place(a, b), [x, y]);
		await k.hold(ms / steps);
	}
	await page.mouse.up();
}

export default {
	name: 'present-pdf',
	url: 'http://localhost:5199/',
	layoutWidth: 1280,
	locale: 'en-US',
	camera: { wide: { z: 1 } },

	async run(k) {
		const page = k.page;
		const firstPage = page.locator('.pdf-page').nth(0);
		const spans = firstPage.locator('.pdf-text span');
		await spans.first().waitFor({ timeout: 20000 });
		await k.hold(1400);

		// Thumbnails: shown, then hidden; the page widens to fit.
		k.mark('thumbs');
		await k.click(page.getByRole('button', { name: 'Page thumbnails' }));
		await k.hold(1500);

		// Select a sentence: the comment box opens on it.
		k.mark('text');
		const startWord = await spans.filter({ hasText: /^これは$/ }).first().boundingBox();
		const endWord = await spans.filter({ hasText: /^PDF$/ }).first().boundingBox();
		await drag(
			k,
			[startWord.x + 1, startWord.y + startWord.height / 2],
			[endWord.x + endWord.width - 1, endWord.y + endWord.height / 2],
		);
		await k.hold(700);
		await page.keyboard.type('Make this sentence shorter.', { delay: 55 });
		await k.hold(500);
		await page.keyboard.press('Enter');
		k.mark('text-sent');
		await k.hold(2200);

		// Draw a box around the table, from the blank margin: the comment box opens on it.
		k.mark('table');
		const item = await spans.filter({ hasText: /^Item$/ }).first().boundingBox();
		const lastDash = await spans.filter({ hasText: /^—$/ }).last().boundingBox();
		const paper = await firstPage.boundingBox();
		await drag(
			k,
			[paper.x + paper.width * 0.07, item.y - 14],
			[paper.x + paper.width * 0.93, lastDash.y + lastDash.height + 14],
			1100,
		);
		await k.hold(700);
		await page.keyboard.type('Add a column for the unit.', { delay: 55 });
		await k.hold(500);
		await page.keyboard.press('Enter');
		k.mark('table-sent');
		await k.hold(2600);
		k.mark('outro');
	},

	captions: [
		{ from: 'thumbs', offset: 0.2, until: 'text', text: 'Thumbnails on and off' },
		{ from: 'text', offset: 0.3, until: 'text-sent', text: 'Select text, and tell or ask the agent about it' },
		{ from: 'text-sent', offset: 0.2, until: 'table', text: 'Sent to the agent with the text it is on' },
		{ from: 'table', offset: 0.3, until: 'table-sent', text: 'Or draw a box around a figure or a table' },
		{ from: 'table-sent', offset: 0.2, until: 'outro', untilOffset: 0.6, text: 'The box arrives with the text inside it' },
	],
};
