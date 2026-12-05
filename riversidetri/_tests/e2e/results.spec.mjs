import { test, expect, event } from "./fixtures.mjs";

// One finisher's events: erg, then arrival and finish this many seconds after the start.
function finisher(id, erg, arriveS, finishS, k, t0) {
  return [
    event("erg", { competitor: id, value: String(erg) }),
    event("tap", { id: "in-" + k, station: "entrance", time: t0 + arriveS * 1000 }),
    event("name", { target: "in-" + k, competitor: id }),
    event("tap", { id: "out-" + k, station: "exit", time: t0 + finishS * 1000 }),
    event("name", { target: "out-" + k, competitor: id }),
  ];
}

test("results rank finishers and list non-traditional ones separately", async ({ signedIn, api }) => {
  const t0 = Date.now() - 3 * 3600e3;
  api.events.push(
    event("start", { value: "7:15", time: t0 }),
    event("start", { value: "8:10", time: t0 }),
    ...finisher("c0000003", 21267, 4486.2, 5911.8, 1, t0),
    ...finisher("c0000001", 22960, 5186, 7134.4, 2, t0),
    ...finisher("c0000004", 18167, 3760, 5707.4, 3, t0),
  );
  await signedIn.goto("/results.html");
  const overall = signedIn.locator("#overall tbody tr");
  await expect(overall).toHaveCount(2);
  await expect(overall.first()).toContainText("Sam Carter");
  await expect(overall.first()).toContainText("1:38:31.8");
  await expect(signedIn.locator("#nontrad")).toContainText("Blair Nolan*");
  await expect(signedIn.locator("#nontrad")).toContainText("1:35:07.4");
  await expect(signedIn.getByText("* denotes non-traditional tri (not eligible for awards)")).toBeVisible();
  await expect(signedIn.locator("#race-meta")).toHaveText("Saturday, December 5 · 3 finishers");
});

test("before anyone finishes, it says so", async ({ signedIn }) => {
  await signedIn.goto("/results.html");
  await expect(signedIn.getByText("No one has finished yet.")).toBeVisible();
  await expect(signedIn.locator("#race-meta")).toHaveText("Saturday, December 5"); // no "0 finishers"
  await expect(signedIn.locator("#nontrad-block")).toBeHidden();
});

test("the results are narrow enough to screenshot for the email, with the crest beside the title", async ({ signedIn }) => {
  await signedIn.goto("/results.html");
  const width = await signedIn.locator(".desk-head").evaluate((el) => el.getBoundingClientRect().width);
  expect(width).toBe(624);
  const crest = signedIn.locator(".desk-head img.crest");
  await expect(crest).toBeVisible();
  expect((await crest.boundingBox()).height).toBe(56);
});

test("on a phone the results tables scroll sideways rather than squeezing names over times", async ({ signedIn, api }) => {
  const t0 = Date.now() - 3 * 3600e3;
  api.events.push(event("start", { value: "7:15", time: t0 }), ...finisher("c0000003", 21267, 4486.2, 5911.8, 1, t0));
  await signedIn.setViewportSize({ width: 375, height: 812 });
  await signedIn.goto("/results.html");
  const name = signedIn.locator("#overall tbody td.l").first();
  await expect(name).toHaveText("Sam Carter");
  // The name fits in its own column, as wide as on a laptop, and the table scrolls inside its box, not the page.
  expect(await name.evaluate((td) => td.scrollWidth <= td.clientWidth)).toBe(true);
  expect(await signedIn.locator("#overall table").evaluate((t) => t.offsetWidth)).toBe(624);
  expect(await signedIn.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
});

test("every column sorts both tables, fastest total first by default, and places stay put", async ({ signedIn, api }) => {
  const t0 = Date.now() - 3 * 3600e3;
  api.events.push(
    event("start", { value: "7:15", time: t0 }),
    event("start", { value: "8:10", time: t0 }),
    ...finisher("c0000003", 21267, 4486.2, 5911.8, 1, t0), // Sam: fastest total
    ...finisher("c0000001", 22960, 5186, 7134.4, 2, t0),   // Dana: slowest erg
    ...finisher("c0000002", 20000, 6000, 8000, 3, t0),     // Jamie: fastest erg, slowest total
    ...finisher("c0000004", 18167, 3760, 5707.4, 4, t0),   // Blair: non-traditional
  );
  await signedIn.goto("/results.html");
  const names = () => signedIn.locator("#overall tbody tr td:nth-child(2)").allTextContents();
  const places = () => signedIn.locator("#overall tbody tr td:nth-child(1)").allTextContents();
  await expect.poll(names).toEqual(["Sam Carter", "Dana Price", "Jamie Lowe"]);
  await expect(signedIn.locator("#overall th[aria-sort]")).toHaveText("Total");
  await expect(signedIn.locator("#overall th[aria-sort]")).toHaveAttribute("aria-sort", "ascending");

  const erg = signedIn.locator("#overall").getByRole("button", { name: "Erg" });
  await erg.click();
  await expect.poll(names).toEqual(["Jamie Lowe", "Sam Carter", "Dana Price"]);
  expect(await places()).toEqual(["3", "1", "2"]);
  await expect(erg).toBeFocused();
  await expect(signedIn.locator("#nontrad th[aria-sort]")).toHaveText("Erg");
  await expect(signedIn.locator("#nontrad")).toContainText("Blair Nolan*");
  await expect(signedIn.locator("#overall")).not.toContainText("Blair Nolan");

  await erg.click();
  await expect.poll(names).toEqual(["Dana Price", "Sam Carter", "Jamie Lowe"]);
  await expect(signedIn.locator("#overall th[aria-sort]")).toHaveAttribute("aria-sort", "descending");

  await signedIn.locator("#overall").getByRole("button", { name: "Name" }).click();
  await expect.poll(names).toEqual(["Dana Price", "Jamie Lowe", "Sam Carter"]);
  await signedIn.locator("#overall").getByRole("button", { name: "Place" }).click();
  await expect.poll(names).toEqual(["Sam Carter", "Dana Price", "Jamie Lowe"]);
});
