import { test, expect, event, started, PIN } from "./fixtures.mjs";

test("the organizer page asks for the PIN only, then starts a flight", async ({ app, api }) => {
  await app.goto("/organizer.html");
  await expect(app).toHaveURL(/index\.html\?next=organizer$/);
  await expect(app.getByText("Which station are you at?")).toBeHidden();
  await app.getByLabel("PIN").fill(PIN);
  await app.getByRole("button", { name: "Open the organizer page" }).click();
  await expect(app).toHaveURL(/organizer\.html$/);
  await app.getByRole("button", { name: "Start 7:15 flight" }).click();
  await expect(app.locator("#flights")).toContainText("Started at");
  await expect.poll(() => api.events.filter((e) => e.type === "start").length).toBe(1);
});

test("a start time can be changed by typing it", async ({ signedIn, api }) => {
  api.events.push(started("7:15", 30));
  await signedIn.goto("/organizer.html");
  await signedIn.getByRole("button", { name: "Change start time" }).click();
  await signedIn.getByLabel("Start time for the 7:15 flight").fill("7:17:05");
  await signedIn.getByRole("button", { name: "Save", exact: true }).click();
  // Early in the morning 7:17 is later than now, which asks first.
  const useIt = signedIn.getByRole("button", { name: "Use it" });
  if (await useIt.isVisible()) await useIt.click();
  await expect(signedIn.locator("#flights")).toContainText("Started at 7:17:05");
  await expect(signedIn.locator("#flights")).toContainText("2 min 5 s after 7:15");
});

test("needs attention lists problems in plain sentences", async ({ signedIn, api }) => {
  api.rows.push({ row: 6, id: "", name: "", number: "9", flight: "8:10", nontrad: "" });
  await signedIn.goto("/organizer.html");
  await expect(signedIn.locator("#issues")).toContainText("Row 6 of Competitors has no name, so it's left out.");
});

test("an erg time can be fixed from the Everyone table", async ({ signedIn, api }) => {
  api.events.push(started("8:10", 50), event("erg", { competitor: "c0000001", value: "22960" }));
  await signedIn.goto("/organizer.html");
  await signedIn.getByRole("button", { name: "Dana Price" }).click();
  const field = signedIn.getByLabel("Erg time for Dana Price");
  for (let i = 0; i < 5; i++) await field.press("Backspace");
  await field.pressSequentially("38061");
  await signedIn.getByRole("button", { name: "Save erg time" }).click();
  await expect(signedIn.locator("#everyone")).toContainText("38:06.1");
});

test("a big start-time change asks first", async ({ signedIn, api }) => {
  api.events.push(started("7:15", 30));
  await signedIn.goto("/organizer.html");
  await signedIn.getByRole("button", { name: "Change start time" }).click();
  await signedIn.getByLabel("Start time for the 7:15 flight").fill("7:45:00");
  await signedIn.getByRole("button", { name: "Save", exact: true }).click();
  await expect(signedIn.locator("#flights")).toContainText("That's 30 min after 7:15. Use it anyway?");
  await signedIn.getByRole("button", { name: "Change it" }).click();
  await expect(signedIn.getByLabel("Start time for the 7:15 flight")).toHaveValue("7:45:00");
  await signedIn.getByRole("button", { name: "Save", exact: true }).click();
  await signedIn.getByRole("button", { name: "Use it" }).click();
  await expect(signedIn.locator("#flights")).toContainText("Started at 7:45:00");
});

test("focus goes to the next sensible control after actions", async ({ signedIn, api }) => {
  await signedIn.goto("/organizer.html");
  await signedIn.getByRole("button", { name: "Start 7:15 flight" }).click();
  await expect(signedIn.getByRole("button", { name: "Change start time" })).toBeFocused();
  await signedIn.getByRole("button", { name: "Undo start" }).click();
  await signedIn.getByRole("button", { name: "Keep it" }).click();
  await expect(signedIn.getByRole("button", { name: "Undo start" })).toBeFocused();
  await signedIn.getByRole("button", { name: "Undo start" }).click();
  await signedIn.getByRole("button", { name: "Undo start" }).click();
  await expect(signedIn.getByRole("button", { name: "Start 7:15 flight" })).toBeFocused();
});

test("Escape cancels the start field and the undo question", async ({ signedIn, api }) => {
  api.events.push(started("7:15", 30));
  await signedIn.goto("/organizer.html");
  await signedIn.getByRole("button", { name: "Change start time" }).click();
  await signedIn.getByLabel("Start time for the 7:15 flight").press("Escape");
  await expect(signedIn.getByRole("button", { name: "Change start time" })).toBeFocused();
  await signedIn.getByRole("button", { name: "Undo start" }).click();
  await signedIn.keyboard.press("Escape");
  await expect(signedIn.getByRole("button", { name: "Undo start" })).toBeFocused();
  expect(api.events.filter((e) => e.type === "void").length).toBe(0);
});

test("edit-row buttons say which time they act on, and focus stays in the row", async ({ signedIn, api }) => {
  api.events.push(started("8:10", 50), event("tap", { id: "t-in", station: "entrance", time: Date.now() - 600_000 }),
    event("name", { target: "t-in", competitor: "c0000001" }));
  await signedIn.goto("/organizer.html");
  await signedIn.getByRole("button", { name: "Dana Price" }).click();
  await expect(signedIn.getByRole("button", { name: /^Remove the name from the arrival at \d+:\d\d:\d\d\.\d$/ })).toBeVisible();
  await signedIn.getByRole("button", { name: /^Delete the arrival time / }).click();
  const again = signedIn.getByRole("button", { name: /^Click again to delete the arrival time / });
  await expect(again).toBeFocused();
  await again.click();
  await expect(signedIn.getByRole("button", { name: "Close" })).toBeFocused();
  await signedIn.getByLabel("Erg time for Dana Price").pressSequentially("38061");
  await signedIn.getByRole("button", { name: "Save erg time" }).click();
  await expect(signedIn.getByRole("button", { name: "Dana Price" })).toBeFocused();
});

test("typed start text survives a re-render, and flights stay fresh while an erg row is open", async ({ signedIn, api }) => {
  api.events.push(started("7:15", 30));
  await signedIn.goto("/organizer.html");
  await signedIn.getByRole("button", { name: "Change start time" }).click();
  await signedIn.getByLabel("Start time for the 7:15 flight").fill("7:16:30");
  await signedIn.locator("#race-name").click();
  api.events.push(started("8:10", 5));
  await expect(signedIn.locator('[data-flight="8:10"]')).toContainText("Started at");
  await expect(signedIn.getByLabel("Start time for the 7:15 flight")).toHaveValue("7:16:30");
  await signedIn.getByRole("button", { name: "Cancel" }).click();
  await signedIn.getByRole("button", { name: "Dana Price" }).click();
  await signedIn.getByLabel("Erg time for Dana Price").focus();
  api.events.push(started("7:15", 1));
  await expect(signedIn.locator('[data-flight="7:15"]')).toContainText("Started at");
});

test("Fix on a stadium time with no start goes to the flight's button", async ({ signedIn, api }) => {
  api.events.push(event("tap", { id: "t-s", station: "entrance", time: Date.now() - 60_000 }),
    event("name", { target: "t-s", competitor: "c0000001" }));
  await signedIn.goto("/organizer.html");
  await signedIn.locator("#issues").getByRole("button", { name: "Fix" }).first().click();
  await expect(signedIn.getByRole("button", { name: "Start 8:10 flight" })).toBeFocused();
});

test("Everyone shows how long each person has been on their leg, and nothing for legs not run", async ({ signedIn, api }) => {
  const ago = (min) => Date.now() - min * 60_000;
  api.events.push(
    started("7:15", 50),
    started("8:10", 45),
    event("erg", { competitor: "c0000004", value: "18167" }), // Blair: 30:16.7 on the erg, so 19 min on the run
    event("erg", { competitor: "c0000001", value: "18000" }), // Dana: 30:00.0 on the erg
    event("tap", { id: "in-1", station: "entrance", time: ago(3) }),
    event("name", { target: "in-1", competitor: "c0000001" }), // Dana: 3 min in the stadium
  );
  await signedIn.goto("/organizer.html");
  const cells = (name) => signedIn.locator("#everyone tr", { hasText: name }).locator("td");
  // Columns: #, name, flight, status, erg, run, stadium, total
  await expect(cells("Sam Carter").nth(4)).toHaveText("50 min");
  await expect(cells("Blair Nolan").nth(5)).toHaveText("19 min");
  await expect(cells("Dana Price").nth(6)).toHaveText("3 min");
  await expect(cells("Jamie Lowe").nth(4)).toHaveText("45 min");
  for (const name of ["Sam Carter", "Blair Nolan", "Dana Price", "Jamie Lowe"]) {
    await expect(cells(name).nth(7)).toHaveText(""); // no total yet, and no dash
  }
  await expect(cells("Sam Carter").nth(5)).toHaveText("");
  await expect(signedIn.locator("#everyone")).not.toContainText("–");
});

test("the organizer page keeps only the words that help", async ({ signedIn, api }) => {
  const d = new Date();
  d.setHours(7, 15, 0, 0);
  api.events.push(event("start", { value: "7:15", time: d.getTime(), created: d.getTime() }));
  await signedIn.goto("/organizer.html");
  await expect(signedIn.locator("#flights")).toContainText("Started at 7:15:00");
  await expect(signedIn.locator("#flights")).not.toContainText("Right on"); // said only when a start is off
  // On its own, "Started at" keeps the main text style, not the small gray one of the note under it.
  const startedAt = signedIn.locator("#flights .num");
  expect(await startedAt.evaluate((el) => getComputedStyle(el).fontSize)).toBe("16px");
  expect(await startedAt.evaluate((el) => getComputedStyle(el).color)).toBe("rgb(21, 23, 27)");
  await expect(signedIn.locator("main")).not.toContainText("Start each flight when it actually starts rowing");
  await expect(signedIn.locator("main")).not.toContainText("Click a name to fix a time.");
  await expect(signedIn.locator("#issues")).toHaveText("Nothing needs attention.");
});

test("the old organiser.html address goes to the organizer page", async ({ signedIn }) => {
  await signedIn.goto("/organiser.html");
  await expect(signedIn).toHaveURL(/\/organizer\.html$/);
  await expect(signedIn.getByRole("link", { name: "Organizer" })).toBeVisible();
});

// A time of day as typed on the organizer page, with am/pm so any hour reads one way.
function typed(ms) {
  const d = new Date(ms);
  const h = d.getHours();
  return (h % 12 || 12) + ":" + String(d.getMinutes()).padStart(2, "0") + ":" + String(d.getSeconds()).padStart(2, "0") + (h < 12 ? " am" : " pm");
}

test("a missed arrival can be typed in, and the total follows", async ({ signedIn, api }) => {
  const ago = (min) => Date.now() - min * 60_000;
  api.events.push(started("7:15", 80), event("erg", { competitor: "c0000003", value: "21267" }),
    event("tap", { id: "t-out", station: "exit", time: ago(5) }), event("name", { target: "t-out", competitor: "c0000003" }));
  await signedIn.goto("/organizer.html");
  await expect(signedIn.locator("#issues")).toContainText("Sam Carter has finished but has no stadium arrival");
  await signedIn.getByRole("button", { name: "Fix" }).click();
  const at = Math.floor(ago(20) / 1000) * 1000;
  await signedIn.getByLabel("Arrival", { exact: true }).fill(typed(at));
  await signedIn.getByRole("button", { name: "Save arrival" }).click();
  await expect(signedIn.getByRole("button", { name: "Close" })).toBeFocused();
  await expect(signedIn.locator("#issues")).toContainText("Nothing needs attention");
  const row = signedIn.locator("tr", { has: signedIn.getByRole("button", { name: "Sam Carter" }) });
  await expect(row).toContainText("Finished");
  await expect(row.locator("td.strong")).not.toBeEmpty();
  await expect.poll(() => api.events.filter((e) => e.type === "tap" && e.station === "entrance").map((e) => e.time)).toEqual([at]);
  const tap = api.events.find((e) => e.type === "tap" && e.station === "entrance");
  await expect.poll(() => api.events.some((e) => e.type === "name" && e.target === tap.id && e.competitor === "c0000003")).toBe(true);
});

test("a finish can be corrected by typing it, and saving it unchanged adds nothing", async ({ signedIn, api }) => {
  const ago = (min) => Date.now() - min * 60_000;
  const old = ago(5);
  api.events.push(started("8:10", 80), event("erg", { competitor: "c0000001", value: "22960" }),
    event("tap", { id: "t-in", station: "entrance", time: ago(20) }), event("name", { target: "t-in", competitor: "c0000001" }),
    event("tap", { id: "t-out", station: "exit", time: old }), event("name", { target: "t-out", competitor: "c0000001" }));
  await signedIn.goto("/organizer.html");
  await signedIn.getByRole("button", { name: "Dana Price" }).click();
  const field = signedIn.getByLabel("Finish", { exact: true });
  const shown = await field.inputValue();
  expect(shown).toMatch(/^\d{1,2}:\d\d:\d\d$/);
  const count = api.events.length;
  await signedIn.getByRole("button", { name: "Save finish" }).click();
  await signedIn.waitForTimeout(500);
  expect(api.events.length).toBe(count);
  const at = Math.floor(ago(3) / 1000) * 1000;
  await field.fill(typed(at));
  await field.press("Enter");
  await expect.poll(() => api.events.some((e) => e.type === "void" && e.target === "t-out")).toBe(true);
  await expect.poll(() => api.events.filter((e) => e.type === "tap" && e.station === "exit" && e.id !== "t-out").map((e) => e.time)).toEqual([at]);
  await expect(signedIn.getByLabel("Finish", { exact: true })).toHaveValue(typed(at).replace(/ [ap]m$/, ""));
  await expect(signedIn.locator("#issues")).toContainText("Nothing needs attention");
});

test("a typed arrival that isn't a time, or is later than now, says so and saves nothing", async ({ signedIn, api }) => {
  api.events.push(started("8:10", 50));
  await signedIn.goto("/organizer.html");
  await signedIn.getByRole("button", { name: "Dana Price" }).click();
  const field = signedIn.getByLabel("Arrival", { exact: true });
  const count = api.events.length;
  await field.fill("soon");
  await signedIn.getByRole("button", { name: "Save arrival" }).click();
  await expect(signedIn.locator("#everyone")).toContainText("Type the arrival time like 9:50:00.");
  await expect(field).toBeFocused();
  await expect(field).toHaveAttribute("aria-invalid", "true");
  await expect(field).toHaveValue("soon");
  await field.fill(typed(Date.now() + 30 * 60_000));
  await field.press("Enter");
  await expect(signedIn.locator("#everyone")).toContainText("That's later than now.");
  await field.press("Escape");
  await expect(signedIn.getByRole("button", { name: "Dana Price" })).toBeFocused();
  await signedIn.waitForTimeout(500);
  expect(api.events.length).toBe(count);
});

test("Enter in the start field asks first about a far-off time, then saves and closes", async ({ signedIn, api }) => {
  api.events.push(started("7:15", 30));
  await signedIn.goto("/organizer.html");
  await signedIn.getByRole("button", { name: "Change start time" }).click();
  await signedIn.getByLabel("Start time for the 7:15 flight").fill("1:00:00 am");
  await signedIn.getByLabel("Start time for the 7:15 flight").press("Enter");
  const useIt = signedIn.getByRole("button", { name: "Use it" });
  await expect(useIt).toBeFocused();
  await useIt.click();
  await expect(signedIn.locator("#flights")).toContainText("Started at 1:00:00");
  await expect(signedIn.getByRole("button", { name: "Change start time" })).toBeFocused();
  await expect(signedIn.getByLabel("Start time for the 7:15 flight")).toHaveCount(0);
});
