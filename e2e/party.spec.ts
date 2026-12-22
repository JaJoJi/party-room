import { expect, test, type Page } from '@playwright/test';
import { PNG, createRoom, joinPlayer, noHorizontalScroll, openScreen, selectGame, shot } from './helpers.ts';

/** The host is a player too: `players[0]` is the host page. */
async function setup(browser: Parameters<typeof createRoom>[0], names: string[]) {
  const { host, code } = await createRoom(browser, names[0]);
  const screen = await openScreen(browser, code);
  const players: Page[] = [host];
  for (const n of names.slice(1)) players.push(await joinPlayer(browser, code, n));
  await expect(host.getByText(`${names.length} online`)).toBeVisible();
  return { host, code, screen, players };
}

test('Most Likely To: host plays too, custom + random content, image upload, voting, reveal, reconnect', async ({ browser }) => {
  const names = ['Zed', 'Ana', 'Ben', 'Cy'];
  const { host, screen, players } = await setup(browser, names);
  await expect(host.getByText('(you · host)')).toBeVisible();
  await expect(screen.getByText('Players (4)')).toBeVisible();
  await shot(host, 'host-lobby');
  await shot(players[1], 'player-lobby');
  for (const p of players.slice(1)) await noHorizontalScroll(p);

  await players[1].getByRole('button', { name: /I’m ready/ }).click();
  await expect(host.getByText('2 ready')).toBeVisible(); // host is always ready

  // Reconnect: reload keeps the same seat (no duplicate player).
  await players[2].reload();
  await expect(players[2].getByText('You’re in! 🎉')).toBeVisible();
  await host.reload();
  await expect(host.getByText('4 online')).toBeVisible();
  await expect(screen.getByText('Players (4)')).toBeVisible();

  await selectGame(host, 'Most Likely To');
  await host.getByRole('switch', { name: /Everyone adds a question/ }).uncheck(); // host writes them all here
  await host.getByRole('button', { name: /Random question/ }).click();
  await expect(host.getByText('QUESTION 1')).toBeVisible();
  await host.getByRole('button', { name: /Write my own/ }).click();
  const custom = host.locator('.item-card').nth(1);
  await custom.getByRole('textbox').first().fill('Who would adopt a goose?');
  await custom.locator('input[type=file]').setInputFiles({ name: 'goose.png', mimeType: 'image/png', buffer: PNG });
  await expect(custom.locator('.thumb img[src^="/uploads/"]')).toBeVisible();
  await expect(host.getByText('✓ Saved')).toBeVisible();
  await shot(host, 'host-setup');

  await host.getByRole('button', { name: /Start Most Likely To/ }).click();
  await expect(host.getByRole('tab', { name: /My turn/ })).toHaveAttribute('aria-selected', 'true');
  for (let round = 0; round < 2; round++) {
    for (const [i, p] of players.entries()) {
      await expect(p.locator('.topic .q')).toBeVisible();
      await expect(p.getByRole('button', { name: names[i], exact: true })).toBeDisabled(); // no self votes
      await p.getByRole('button', { name: names[(i + 1) % 4], exact: true }).click();
      if (i < 3) await expect(p.getByText(/Vote locked in/)).toBeVisible();
      else await expect(p.getByText('That’s you! 😳')).toBeVisible(); // last vote reveals the round
    }
    if (round === 0) {
      await shot(host, 'host-playing');
      await host.getByRole('tab', { name: /Big screen/ }).click();
      await expect(host.getByText('It’s a tie!', { exact: false })).toBeVisible();
      await host.getByRole('tab', { name: /My turn/ }).click();
    }
    await expect(screen.getByText('It’s a tie!', { exact: false })).toBeVisible();
    await host.getByRole('button', { name: round === 0 ? 'Next question' : 'Final results' }).click();
  }
  await expect(screen.getByText('The verdicts')).toBeVisible();
  await expect(host.getByText('The verdicts')).toBeVisible();
  await expect(screen.getByText('Who would adopt a goose?')).toBeVisible();

  await host.getByRole('button', { name: /Back to lobby/ }).click();
  await expect(players[1].getByText('You’re in! 🎉')).toBeVisible();
});

test('Most Likely To: players add questions, 18+ mode unlocks spicy prompts', async ({ browser }) => {
  const names = ['Zed', 'Pia', 'Quin', 'Rex'];
  const { host, screen, players } = await setup(browser, names);
  await selectGame(host, 'Most Likely To');
  await expect(host.getByRole('switch', { name: /Everyone adds a question/ })).toBeChecked();

  // 18+ is off by default: no spicy chips. Turning it on needs confirmation and shows everywhere.
  await expect(host.getByRole('button', { name: /Spicy 18\+/ })).toHaveCount(0);
  await host.getByRole('switch', { name: '18+ mode' }).click();
  await host.getByRole('button', { name: /Everyone here is 18\+/ }).click();
  await expect(host.getByText('ON', { exact: true })).toBeVisible();
  await expect(players[1].getByText('18+ mode is on', { exact: false })).toBeVisible();
  await expect(screen.getByText('🔞 18+ mode')).toBeVisible();
  await host.getByRole('button', { name: /Spicy 18\+/ }).click();
  await host.getByRole('button', { name: /Random question/ }).click();
  const spicy = (await host.locator('.item-card textarea').first().inputValue())!;
  expect(spicy).toMatch(/^Who is most likely to /);
  await expect(host.getByText('✓ Saved')).toBeVisible();
  await shot(host, 'host-adult');
  await host.getByRole('button', { name: /Start Most Likely To/ }).click();

  await expect(screen.getByText('Everyone, add a question!')).toBeVisible();
  const endings = ['steal a car', 'cry at a wedding', 'forget their keys', 'adopt ten cats'];
  for (const [i, p] of players.entries()) {
    await expect(p.getByText('Add a question for the group')).toBeVisible();
    await p.getByPlaceholder('…forget their own birthday').fill(endings[i]);
    await expect(p.getByText(`“Who is most likely to ${endings[i]}?”`)).toBeVisible();
    if (i === 1) await shot(p, 'player-mlt-collect');
    await p.getByRole('button', { name: 'Add my question' }).click();
  }
  // 1 host question + 4 player questions.
  await expect(screen.locator('.topic .q')).toBeVisible();
  const view = await host.evaluate(() => document.body.textContent);
  expect(view).toBeTruthy();
  for (const [i, p] of players.entries()) await p.getByRole('button', { name: names[(i + 1) % 4], exact: true }).click();
  await expect(screen.getByText('It’s a tie!', { exact: false })).toBeVisible();
  await host.getByRole('button', { name: 'Next question' }).click();
  for (let r = 1; r < 5; r++) {
    await host.getByRole('button', { name: /Skip waiting/ }).click();
    await host.getByRole('button', { name: r === 4 ? 'Final results' : 'Next question' }).click();
  }
  await expect(screen.getByText('The verdicts')).toBeVisible();
  for (const e of endings) await expect(screen.getByText(`Who is most likely to ${e}?`)).toBeVisible();
  await expect(screen.getByText(spicy)).toBeVisible();
});

test('Find The Liar: host gets a secret card too, nothing leaks to the big screen', async ({ browser }) => {
  const names = ['Zed', 'Dee', 'Eli', 'Fay'];
  const { host, screen, players } = await setup(browser, names);
  await selectGame(host, 'Find The Liar');
  await host.getByRole('switch', { name: /Everyone adds a prompt/ }).uncheck(); // host-made content in this test
  await host.getByRole('button', { name: /Write my own/ }).click();
  await host.locator('.item-card').first().getByRole('textbox').first().fill('Describe your dream breakfast');
  await expect(host.getByText('✓ Saved')).toBeVisible();
  await host.getByRole('button', { name: /Start Find The Liar/ }).click();

  await expect(screen.getByText('Check your secret card')).toBeVisible();
  let liar = -1;
  for (const [i, p] of players.entries()) {
    await p.getByRole('button', { name: 'Reveal your secret card' }).click();
    const back = p.locator('.secret-back');
    await expect(back).toContainText(/LIAR|dream breakfast/);
    if ((await back.textContent())!.includes('LIAR')) liar = i;
  }
  expect(liar).toBeGreaterThanOrEqual(0);
  await expect(screen.getByText('Answer out loud')).toBeVisible();
  expect(await screen.locator('body').textContent()).not.toContain('dream breakfast');
  // The host's big-screen tab is public too.
  await host.getByRole('tab', { name: /Big screen/ }).click();
  expect(await host.locator('body').textContent()).not.toContain('dream breakfast');
  await host.getByRole('tab', { name: /My turn/ }).click();

  await host.getByRole('button', { name: 'Start voting' }).click();
  for (const [i, p] of players.entries()) {
    const target = i === liar ? names[(i + 1) % 4] : names[liar];
    await p.getByRole('button', { name: target, exact: true }).click();
  }
  await expect(screen.getByText('Caught red-handed! 🎯')).toBeVisible();
  const honest = players.find((_, i) => i !== liar)!;
  await expect(honest.getByText('You spotted them! +1')).toBeVisible();
  await host.getByRole('button', { name: 'Final scores' }).click();
  await expect(screen.getByText('Final scores')).toBeVisible();
});

test('Tier list: every player adds a topic, then tap-to-place ranking, results and insights', async ({ browser }) => {
  const names = ['Zed', 'Gus', 'Hal', 'Ivy'];
  const { host, screen, players } = await setup(browser, names);
  await selectGame(host, 'Rank Your Friends');
  await expect(host.getByRole('switch', { name: /Everyone adds a topic/ })).toBeChecked();
  await expect(host.getByText('No topics needed')).toBeVisible();
  await host.getByRole('button', { name: /Start Rank Your Friends/ }).click(); // no host topics needed

  await expect(screen.getByText('Everyone, add a topic!')).toBeVisible();
  const topics = ['Who would survive a zombie apocalypse?', 'Best dancer', 'Most likely to be famous', 'Worst cook'];
  for (const [i, p] of players.entries()) {
    await expect(p.getByText('Add a topic for everyone to rank')).toBeVisible();
    if (i === 1) {
      // Duplicate topics are rejected.
      await p.getByPlaceholder(/deserted island/).fill(topics[0]);
      await p.getByRole('button', { name: 'Add my topic' }).click();
      await expect(p.getByText(/already added that one/)).toBeVisible();
    }
    await p.getByPlaceholder(/deserted island/).fill(topics[i]);
    if (i === 2) await p.locator('input[type=file]').setInputFiles({ name: 'pic.png', mimeType: 'image/png', buffer: PNG });
    if (i === 2) await expect(p.locator('.thumb img[src^="/uploads/"]')).toBeVisible();
    if (i === 0) await shot(p, 'host-topic-form');
    if (i === 1) await shot(p, 'player-topic-form');
    if (i < 3) {
      await p.getByRole('button', { name: 'Add my topic' }).click();
      await expect(p.getByText('Added! Waiting for the others')).toBeVisible();
      expect(await screen.locator('body').textContent()).not.toContain(topics[i]); // stays secret
    } else await p.getByRole('button', { name: 'Add my topic' }).click();
  }
  await shot(screen, 'screen-collect');

  // Round 1: everyone ranks.
  await expect(screen.getByText(/topic by/)).toBeVisible();
  const first = (await screen.locator('.topic .q').textContent())!;
  expect(topics).toContain(first);
  for (const [pi, p] of players.entries()) {
    await expect(p.getByText(first)).toBeVisible();
    if (pi > 0) await noHorizontalScroll(p);
    for (const [ti, n] of names.entries()) {
      await p.locator('.pool').getByRole('button', { name: n, exact: true }).click();
      const tier = pi === 3 && ti === 3 ? 0 : ti; // Ivy rates herself S
      await p.locator('.tier-row').nth(tier).click();
    }
    await p.getByRole('button', { name: 'Lock in ranking' }).click();
  }
  await expect(screen.getByText('Group tier list')).toBeVisible();
  await expect(screen.getByText('Reads the room')).toBeVisible();
  await shot(screen, 'screen-tier-reveal');

  // The other three topics: the host skips through.
  for (let r = 1; r < 4; r++) {
    await host.getByRole('button', { name: 'Next topic' }).click();
    await host.getByRole('button', { name: /Skip waiting/ }).click();
  }
  await host.getByRole('button', { name: 'Final recap' }).click();
  await expect(screen.getByText('Tier list recap')).toBeVisible();
  for (const t of topics) await expect(screen.getByText(t)).toBeVisible();
});

test('Everyone adds a dilemma; profile photos; drinking mode tells the minority to drink', async ({ browser }) => {
  const names = ['Zed', 'Jo', 'Kai'];
  const { host, code, screen, players } = await setup(browser, names);

  // A 4th player joins with a profile photo (the join form uploads it first).
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const lu = await ctx.newPage();
  await lu.goto(`/join/${code}`);
  await lu.getByPlaceholder('e.g. Sam').fill('Lu');
  await lu.locator('input[type=file]').setInputFiles({ name: 'me.png', mimeType: 'image/png', buffer: PNG });
  await expect(lu.getByText('Profile photo ✅')).toBeVisible();
  await lu.getByRole('button', { name: /Let’s go/ }).click();
  await expect(lu.getByText('You’re in! 🎉')).toBeVisible();
  players.push(lu);
  await expect(screen.locator('.avatar img')).toHaveCount(1);
  await expect(host.locator('.avatar img')).toHaveCount(1);

  // A player can add a photo from the lobby too.
  await players[1].locator('input[type=file]').setInputFiles({ name: 'jo.png', mimeType: 'image/png', buffer: PNG });
  await expect(screen.locator('.avatar img')).toHaveCount(2);

  await selectGame(host, 'Would You Rather');
  await expect(host.getByRole('switch', { name: /Everyone adds a dilemma/ })).toBeChecked();
  await host.getByRole('switch', { name: 'Drinking mode' }).click();
  await expect(players[2].getByText('Drinking mode is on', { exact: false })).toBeVisible();
  await expect(screen.getByText('The minority drinks', { exact: false })).toBeVisible();
  await shot(host, 'host-modes');
  await host.getByRole('button', { name: /Start Would You Rather/ }).click();

  await expect(screen.getByText('Everyone, add a dilemma!')).toBeVisible();
  const opts = [['Fly', 'Swim'], ['Sing', 'Dance'], ['Tea', 'Coffee'], ['Cats', 'Dogs']];
  for (const [i, p] of players.entries()) {
    await p.getByPlaceholder('Be able to fly').fill(opts[i][0]);
    await p.getByPlaceholder('Be invisible').fill(opts[i][1]);
    if (i === 3) await shot(p, 'player-wyr-collect');
    await p.getByRole('button', { name: 'Add my dilemma' }).click();
  }
  // 3 pick A, the host picks B: the host drinks.
  for (const [i, p] of players.entries()) await p.locator(`.wyr-opt.${i === 0 ? 'b' : 'a'}`).click();
  await expect(host.getByText('Drink 1 sip!')).toBeVisible();
  await expect(players[1].getByText('The minority: drink!')).toBeVisible();
  await expect(screen.getByText('The minority: drink!')).toBeVisible();
  await shot(host, 'host-drink');
  await shot(players[1], 'player-drink-other');
});

test('Thai language: each phone picks its own language, the host’s language sets the prompts', async ({ browser }) => {
  const names = ['Zed', 'Pim', 'Joe'];
  const { host, screen, players } = await setup(browser, names);

  await host.getByRole('button', { name: 'ไทย' }).click();
  await expect(host.getByRole('heading', { name: 'เลือกเกม' })).toBeVisible();
  await expect(host.getByText('3 online')).toHaveCount(0);
  await expect(host.getByText('ออนไลน์ 3')).toBeVisible();

  await players[1].getByRole('button', { name: 'ไทย' }).click();
  await expect(players[1].getByText('เข้ามาแล้ว! 🎉')).toBeVisible();
  await expect(players[2].getByText('You’re in! 🎉')).toBeVisible(); // Joe keeps English
  await screen.getByRole('button', { name: 'ไทย' }).click();
  await expect(screen.getByText('สแกนเพื่อเข้าร่วม')).toBeVisible();

  await host.getByRole('radio', { name: /ใครน่าจะ…ที่สุด/ }).click();
  await host.getByRole('button', { name: /สุ่มคำถาม/ }).click();
  await expect(host.locator('.item-card textarea').first()).toHaveValue(/^ใครน่าจะ.+มากที่สุด\?$/);
  await expect(host.getByText('✓ บันทึกแล้ว')).toBeVisible();
  await shot(host, 'host-thai');
  await host.getByRole('button', { name: /เริ่ม ใครน่าจะ/ }).click();

  await expect(screen.getByText('ทุกคน เพิ่มคำถามกันเลย!')).toBeVisible();
  await expect(players[1].getByText('เพิ่มคำถามให้กลุ่ม')).toBeVisible();
  await players[1].getByPlaceholder('…ลืมวันเกิดตัวเอง').fill('ลืมกุญแจบ้าน');
  await expect(players[1].getByText('“ใครน่าจะลืมกุญแจบ้านมากที่สุด?”')).toBeVisible();
  await shot(players[1], 'player-thai-collect');
  await players[1].getByRole('button', { name: 'เพิ่มคำถามของฉัน' }).click();
  await players[2].getByPlaceholder('…forget their own birthday').fill('steal a car');
  await players[2].getByRole('button', { name: 'Add my question' }).click();
  await host.getByPlaceholder('…ลืมวันเกิดตัวเอง').fill('ร้องไห้ตอนดูหนัง');
  await host.getByRole('button', { name: 'เพิ่มคำถามของฉัน' }).click();

  await expect(players[1].getByText('แตะเพื่อนเพื่อโหวต')).toBeVisible();
  await expect(players[2].getByText('Tap a friend to vote')).toBeVisible();
  await shot(screen, 'screen-thai');
});

test('Upload API rejects files that are not images', async ({ request }) => {
  const res = await request.post('/api/images', { multipart: { image: { name: 'x.png', mimeType: 'image/png', buffer: Buffer.from('<svg onload=alert(1)>') } } });
  expect(res.status()).toBe(415);
});

test('Would You Rather and Who Said That play through', async ({ browser }) => {
  const names = ['Zed', 'Jo', 'Kai', 'Lu'];
  const { host, screen, players } = await setup(browser, names);

  await selectGame(host, 'Would You Rather');
  await host.getByRole('switch', { name: /Everyone adds a dilemma/ }).uncheck(); // host-made content in this test
  await host.getByRole('button', { name: /Random dilemma/ }).click();
  await expect(host.getByText('✓ Saved')).toBeVisible();
  await host.getByRole('button', { name: /Start Would You Rather/ }).click();
  for (const [i, p] of players.entries()) await p.locator(`.wyr-opt.${i === 0 ? 'b' : 'a'}`).click();
  await expect(screen.locator('.wyr-opt .pct').first()).toHaveText('75%');
  await host.getByRole('button', { name: 'Summary' }).click();
  await expect(screen.getByText('How the group split')).toBeVisible();
  await host.getByRole('button', { name: /Back to lobby/ }).click();

  await selectGame(host, 'Who Said That\\?');
  await host.getByRole('switch', { name: /Everyone adds a question/ }).uncheck(); // host-made content in this test
  await host.getByRole('button', { name: /Write my own/ }).click();
  await host.locator('.item-card').first().getByRole('textbox').first().fill('Your useless talent?');
  await expect(host.getByText('✓ Saved')).toBeVisible();
  await host.getByRole('button', { name: /Start Who Said That/ }).click();
  for (const [i, p] of players.entries()) {
    await p.getByPlaceholder('Be funny, be honest, be sneaky…').fill(`talent number ${i}`);
    await p.getByRole('button', { name: 'Submit answer' }).click();
  }
  for (let a = 0; a < 4; a++) {
    await expect(screen.getByText(`Answer ${a + 1}/4`, { exact: false })).toBeVisible();
    const text = (await screen.locator('.topic .q').textContent())!;
    const author = Number(text.match(/talent number (\d)/)![1]);
    await expect(players[author].getByText('This one is yours')).toBeVisible();
    for (const [i, p] of players.entries())
      if (i !== author) await p.getByRole('button', { name: names[author], exact: true }).click();
    await expect(screen.getByText('Written by')).toBeVisible();
    await host.getByRole('button', { name: 'Next', exact: true }).click();
  }
  await expect(screen.getByText('Final scores')).toBeVisible();
  await expect(screen.locator('.score-row .pts').first()).toHaveText('3');
});

test('Draw & Guess: drawings pass around and get revealed', async ({ browser }) => {
  const { host, screen, players } = await setup(browser, ['Zed', 'Mo', 'Nia', 'Oz']);
  await selectGame(host, 'Draw & Guess');
  await host.getByRole('switch', { name: /Everyone adds a prompt/ }).uncheck(); // host-made content in this test
  await host.getByLabel(/Seconds per step/).fill('0');
  await expect(host.getByText('✓ Saved')).toBeVisible();
  await host.getByRole('button', { name: /Start Draw & Guess/ }).click();

  const drawOn = async (p: Page) => {
    const box = (await p.locator('canvas').boundingBox())!;
    await p.mouse.move(box.x + 40, box.y + 40);
    await p.mouse.down();
    await p.mouse.move(box.x + 200, box.y + 150, { steps: 8 });
    await p.mouse.up();
    await p.getByRole('button', { name: 'Send drawing' }).click();
  };
  const guess = async (p: Page) => {
    await expect(p.locator('img.drawing')).toBeVisible();
    await p.getByPlaceholder('Your best guess').fill('a line');
    await p.getByRole('button', { name: 'Send guess' }).click();
  };
  for (const p of players) await drawOn(p);
  for (const p of players) await guess(p);
  for (const p of players) await drawOn(p);
  for (const p of players) await guess(p);
  await expect(screen.getByText(/Chain 1\/4/)).toBeVisible();
  for (let i = 0; i < 2; i++) await host.getByRole('button', { name: 'Show next' }).click();
  await expect(screen.locator('img.drawing')).toHaveCount(2);
  await shot(screen, 'screen-draw-reveal');
});
