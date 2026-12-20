import assert from "node:assert/strict";
import test from "node:test";
import { mergeStudyRows } from "./study.ts";

test("study merges links by code without losing result-only or subject-only records", () => {
  const subjects = [{ code: " abc ", name: "Course", moodleUrl: "https://example.test/course" }, { code: "NEW", name: "New course" }];
  const grades = [{ code: "ABC", subject: "Course", academicYearStart: 2026 }, { code: "OLD", subject: "Archive only", academicYearStart: 2026 }, { code: "ABC", subject: "Previous attempt", academicYearStart: 2025 }];
  const rows = mergeStudyRows(subjects, grades, 2026);
  assert.equal(rows.length, 3);
  assert.equal(rows[0].subject?.moodleUrl, "https://example.test/course");
  assert.equal(rows[1].subject, undefined);
  assert.equal(rows[2].grade, undefined);
  assert.ok(rows.every((row) => row.name !== "Previous attempt"));
});
import { createDirectorySearch } from "./directory-search.ts";
import { assertInternalMailEnabled, INTERNAL_MAIL_ENABLED } from "./features.ts";
import { parseWebKreditHistory } from "./webkredit-history.ts";

test("WebKredit history shows deposits and payments, uses operation time and newest first", () => {
  const items = parseWebKreditHistory({ items: [
    { date: "2026-10-06T22:00:00Z", time: "2026-10-07T05:00:51Z", movementTypeName: "Vklad prevodom", reserve: 0, balance: 10 },
    { date: "2026-10-06T22:00:00Z", time: "2026-10-07T06:46:46Z", movementTypeName: "Platba kartou", reserve: 0, balance: -1.4 },
    { date: "2026-10-06T22:00:00Z", time: "2026-10-07T10:25:00Z", reserve: -3.6, balance: 0 },
    { date: "2026-10-31T00:00:00Z", reserve: -23.7, balance: 27.9, isStartOrEnd: true },
  ] });
  assert.deepEqual(items.map((item) => item.amount), [-3.6, -1.4, 10]);
  assert.equal(items[0].date, "2026-10-07T10:25:00Z");
  assert.throws(() => parseWebKreditHistory({}), /INVALID_RESPONSE/);
});

test("paused mail rejects server operations before connecting", () => {
  assert.equal(INTERNAL_MAIL_ENABLED, false);
  assert.throws(() => assertInternalMailEnabled(), /MAIL_DISABLED/);
});

test("directory search coalesces equivalent requests and caches results", async () => {
  let calls = 0;
  const search = createDirectorySearch(async () => { calls++; return { directory: [{ name: "Lukáš Čechovič", mail: "lukas.cechovic@uniza.sk" }] }; });
  const [first, second] = await Promise.all([search("  Čechovič "), search("čechovič")]);
  assert.deepEqual(first, second);
  assert.equal(calls, 1);
  assert.deepEqual(await search("Čechovič"), first);
  assert.equal(calls, 1);
  assert.deepEqual(await search("a"), []);
});

test("directory outage remains an error and allows a new retry", async () => {
  let calls = 0;
  const search = createDirectorySearch(async () => { if (++calls === 1) throw new Error("HTTP_503"); return { directory: [] }; });
  await assert.rejects(search("Test"), /HTTP_503/);
  assert.deepEqual(await search("Test"), []);
  assert.equal(calls, 2);
  const invalid = createDirectorySearch(async () => ({}));
  await assert.rejects(invalid("Test"), /INVALID_RESPONSE/);
});

test("general Moodle entry uses the current UNIZA platform", () => {
  assert.equal(UNIZA_URLS.moodle, "https://moodle.uniza.sk/");
});

import {
  getAcademicYear,
  resolveExamActionUrl,
  resolveExamTermsUrl,
  resolveMoodleUrl,
  resolveSubjectInfoUrl,
  UNIZA_URLS,
} from "./uniza.ts";
import { getBratislavaDayIndex, getScheduleTiming } from "./schedule-timing.ts";
import {
  getAcademicYearStartFromSlovakDate,
  getBratislavaDateKey,
  listDateKeys,
  localDateToUtcIso,
  parseAcademicYears,
  parseWebKreditCanteens,
  parseWebKreditInfoHtml,
  parseWebKreditMenu,
  parseWebKreditOperation,
  parseWebKreditOrders,
} from "./uniza-parsers.ts";
import { parseAivsSubjects } from "./aivs-subjects.ts";
import { examActionHref, examTermKind, groupExamTermsBySubject, isExamChangeConfirmed, parseAivsExamTerms, type ExamTerm } from "./aivs-exams.ts";
import { guessDormCampus, parseAivsDorm } from "./aivs-dorm.ts";
import { parseAivsFaculty } from "./aivs-profile.ts";
import { getAivsScheduleSourceState, isAivsScheduleContinuation } from "./aivs-schedule.ts";
import { localDateTimeToUtcIso } from "./uniza-parsers.ts";
import { applyGradeOverrides, displayedGradeSummary, gradeOverrideKey, gradeSummary, parseGradeOverrides } from "./grade-overrides.ts";
import { getAivsResultsTableYear, parseAivsResultsSummary, selectAivsGradeResult } from "./aivs-grades.ts";
import { createIcsCalendar } from "./calendar.ts";
import { parseInstagramMenuCaption } from "./instagram-menu.ts";
import {
  extractBalancedJson,
  instagramShortcodeFromMediaId,
  isBratislavaInstagramWatchWindow,
  parseInstagramBotHtml,
  parseInstagramProfileBotHtml,
} from "./instagram-scrape.ts";
import { normalizeMailContentId, sanitizeMailHtml } from "./mail-content.ts";
import { listMailAttachmentParts, listMailBodyParts } from "./mail-attachments.ts";
import { isAuthenticatedAivsHtml, isAivsLoginHtml, safeDashboardReturnPath } from "./auth-state.ts";

test("expired AIVS sessions are distinguished from temporary page data", () => {
  assert.equal(isAuthenticatedAivsHtml(""), false);
  assert.equal(isAuthenticatedAivsHtml('<form><input name="heslo"></form>'), false);
  assert.equal(isAuthenticatedAivsHtml("<title>Prihlásenie</title>"), false);
  assert.equal(isAuthenticatedAivsHtml('<b id="mch-name-desk">Test Student</b>'), true);
  assert.equal(isAuthenticatedAivsHtml('<a href="logout.php">Odhlásiť</a>'), true);
  assert.equal(isAuthenticatedAivsHtml('<html><body>Service under maintenance</body></html>'), false);
  assert.equal(isAivsLoginHtml("<input NAME='heslo' type='password'>"), true);
  assert.equal(isAivsLoginHtml('<input name=heslo type=password>'), true);
  assert.equal(isAuthenticatedAivsHtml('<a href="logout.php">Logout</a><input name="heslo">'), false);
});

test("AIVS annual and semester totals preserve the official average and years across study gaps", () => {
  const header = (year: number) => `<table><tr><td>Akademický rok ${year} / ${year + 1}</td></tr></table>`;
  const table = (footer: string) => `<table class="data tien"><tr><td class="sep-mch">Zimný semester</td></tr><tr><td class="sep-mch">${footer}</td></tr></table>`;
  const parsed = parseAivsResultsSummary(header(2026) + table('Priemer: <b>2.98 (3.72 / 2.42)</b> Súčet bodov: <b>32 (3 / 29)</b> Súčet kreditov: <b>32 (3 / 29)</b>') + header(2023) + table('Priemer: 2,06 (1,82 / 2,45) Súčet bodov: 75 (49 / 26) Súčet kreditov: 76 (50 / 26)') + '<p>Celkový priemer: 2.5<br>Celkový počet bodov: 107<br>Celkový počet kreditov: 108</p>');
  assert.deepEqual(parsed.years.map((year) => year.startYear), [2026, 2023]);
  assert.deepEqual(parsed.years[0].total, { average: 2.98, credits: 32, points: 32 });
  assert.deepEqual(parsed.years[0].summer, { average: 2.42, credits: 29, points: 29 });
  assert.deepEqual(parsed.years[1].winter, { average: 1.82, credits: 50, points: 49 });
  assert.deepEqual(parsed.total, { average: 2.5, credits: 108, points: 107 });
  assert.deepEqual(parseAivsResultsSummary('<main>Unavailable</main>').total, { average: null, credits: null, points: null });
});

test("official AIVS averages take precedence while personal estimates remain separate", () => {
  const recorded = { code: "TEST", academicYearStart: 2026, type: "Pov.", grade: "A", credits: 3 };
  const pending = { ...recorded, code: "PENDING", grade: "—", credits: 5 };
  const official = { average: 2.875, credits: 3 };
  assert.deepEqual(displayedGradeSummary([recorded, pending], official), { credits: 3, passed: 1, average: "2.88", source: "aivs" });
  assert.equal(displayedGradeSummary([{ ...pending, grade: "B", localOverride: true }], official).source, "personal");
  assert.equal(displayedGradeSummary([{ ...pending, grade: "B", localOverride: true }], official).average, "1.50");
  assert.equal(displayedGradeSummary([recorded], { average: null, credits: null }).source, "graded");
});

test("elective and compulsory timetable continuation hours are preserved", () => {
  for (const type of ["p", "pv", "v", "l", "c", "pvol", "vyb"]) {
    assert.equal(isAivsScheduleContinuation(`rozvrh_bloky-${type}-c`), true);
    assert.equal(isAivsScheduleContinuation(`rozvrh_bloky-${type}`), false);
  }
  assert.equal(isAivsScheduleContinuation("rozvrh_bloky"), false);
  assert.equal(isAivsScheduleContinuation("rozvrh_bloky-all"), false);
});

test("reminder time uses the offset at the event, including DST transition dates", () => {
  assert.equal(localDateTimeToUtcIso("2026-10-25", "09:00"), "2026-10-25T08:00:00.000Z");
  assert.equal(localDateTimeToUtcIso("2026-03-29", "09:00"), "2026-03-29T07:00:00.000Z");
  assert.equal(localDateTimeToUtcIso("2026-03-29", "02:30"), null);
  assert.equal(localDateTimeToUtcIso("2026-02-31", "09:00"), null);
  assert.equal(localDateTimeToUtcIso("2026-10-07", "25:00"), null);
});

test("personal grades are reversible and do not mutate imported AIVS grades", () => {
  const item = { code: "ABC", academicYearStart: 2025, type: "Pov.", grade: "—", credits: 5 };
  const key = gradeOverrideKey(item);
  const changed = applyGradeOverrides([item], parseGradeOverrides(JSON.stringify({ [key]: "P", bad: "INVALID" })));
  assert.equal(item.grade, "—");
  assert.equal(changed[0].originalGrade, "—");
  assert.equal(changed[0].grade, "P");
  assert.deepEqual(gradeSummary(changed), { credits: 5, passed: 1, average: "—" });
  assert.equal(applyGradeOverrides([item], {})[0].grade, "—");
  assert.notEqual(key, gradeOverrideKey({ ...item, academicYearStart: 2026 }));
});

test("personal A-E grades affect weighted average, FX never earns credits", () => {
  const base = { code: "ABC", academicYearStart: 2025, type: "Pov.", grade: "FX", credits: 5 };
  assert.deepEqual(gradeSummary([base]), { credits: 0, passed: 0, average: "4.00" });
  const changed = applyGradeOverrides([base], { [gradeOverrideKey(base)]: "B" });
  assert.deepEqual(gradeSummary(changed), { credits: 5, passed: 1, average: "1.50" });
  assert.deepEqual(parseGradeOverrides("not JSON"), {});
});

test("mail body loading excludes attached documents and preserves display alternatives", () => {
  const parts = listMailBodyParts({ type: "multipart/mixed", childNodes: [
    { type: "multipart/alternative", childNodes: [
      { part: "1.1", type: "text/plain", parameters: { charset: "windows-1250" } },
      { part: "1.2", type: "text/html" },
    ] },
    { part: "2", type: "text/plain", disposition: "attachment", dispositionParameters: { filename: "notes.txt" } },
    { part: "3", type: "message/rfc822", disposition: "attachment", childNodes: [{ part: "3.1", type: "text/html" }] },
    { part: "4", type: "image/png", id: "poster" },
  ] });
  assert.deepEqual(parts, [{ part: "1.1", type: "text/plain" }, { part: "1.2", type: "text/html" }]);
  assert.deepEqual(listMailBodyParts({ type: "text/plain" }), [{ part: "1", type: "text/plain" }]);
});

test("post-login return path stays inside the dashboard", () => {
  assert.equal(safeDashboardReturnPath("/dashboard/mail"), "/dashboard/mail");
  assert.equal(safeDashboardReturnPath("https://attacker.example"), "/dashboard");
  assert.equal(safeDashboardReturnPath("//attacker.example"), "/dashboard");
  assert.equal(safeDashboardReturnPath("/dashboard\\evil"), "/dashboard");
});

test("mail HTML keeps safe links and rejects active content", () => {
  const html = sanitizeMailHtml(
    `<script>alert(1)</script><a href="javascript:alert(1)">bad</a><a href="https://uniza.sk/path">safe</a>`,
    "INBOX",
    42,
    [],
  );
  assert.doesNotMatch(html, /script|javascript:/i);
  assert.match(html, /href="https:\/\/uniza\.sk\/path"/);
  assert.match(html, /target="_blank"/);
  assert.match(html, /rel="noopener noreferrer"/);
});

test("mail HTML resolves CID images and protects remote image requests", () => {
  assert.equal(normalizeMailContentId(" <Photo@UNIZA> "), "photo@uniza");
  const html = sanitizeMailHtml(
    `<img src="cid:Photo@UNIZA" alt="Inline"><img src="https://images.example/menu.jpg"><img src="http://unsafe.example/pixel.gif">`,
    "Study & notices",
    77,
    [{ contentId: "<photo@uniza>", index: 3 }],
  );
  assert.match(html, /folder=Study%20%26%20notices&amp;uid=77&amp;index=3&amp;disposition=inline/);
  assert.match(html, /src="https:\/\/images\.example\/menu\.jpg"/);
  assert.match(html, /referrerpolicy="no-referrer"/);
  assert.doesNotMatch(html, /unsafe\.example/);
});

test("mail attachment parts exclude message body and preserve MIME order", () => {
  const parts = listMailAttachmentParts({
    type: "multipart/mixed",
    childNodes: [
      { part: "1", type: "text/plain", size: 24 },
      {
        part: "1.2",
        type: "multipart/related",
        childNodes: [
          { part: "1.2.1", type: "text/html", size: 48 },
        ],
      },
      {
        part: "2",
        type: "image/png",
        size: 128,
        id: "menu-photo",
        disposition: "inline",
        dispositionParameters: { filename: "menu.png" },
      },
      {
        part: "3",
        type: "application/pdf",
        size: 256,
        disposition: "attachment",
        parameters: { name: "document.pdf" },
      },
    ],
  });

  assert.deepEqual(parts, [
    { part: "2", filename: "menu.png", contentType: "image/png", size: 128, contentId: "menu-photo", related: true },
    { part: "3", filename: "document.pdf", contentType: "application/pdf", size: 256 },
  ]);
});

test("AIVS faculty parsing supports names that end with Fakulta", () => {
  assert.equal(
    parseAivsFaculty("<main>Fakulta: Strojnícka fakulta Akademický rok: 2026 / 2027</main>"),
    "Strojnícka fakulta",
  );
  assert.equal(
    parseAivsFaculty("<main>Fakulta: Fakulta riadenia a informatiky Študijný program: informatika</main>"),
    "Fakulta riadenia a informatiky",
  );
});

test("AIVS unavailable schedule is not treated as a free day", () => {
  assert.equal(
    getAivsScheduleSourceState("<main><p>Rozvrh je neprístupný.</p></main>"),
    "unavailable",
  );
  assert.equal(
    getAivsScheduleSourceState("<main><div class='rozvrh_tyzden'>Pondelok</div></main>"),
    "available",
  );
  assert.equal(
    getAivsScheduleSourceState('<form><input name="heslo"></form>'),
    "unauthenticated",
  );
});

test("AIVS subjects are deduplicated per semester and useful links are merged", () => {
  const parsed = parseAivsSubjects(`
    <table id="id-tabulka-predmety-s"><tr><td><table>
      <tr><td class="sep">Zimný semester</td></tr>
      <tr><td><a href="planinfo.php?id=1">6BI0001 Informatika</a></td><td></td></tr>
      <tr><td class="sep">Letný semester</td></tr>
      <tr><td><a href="planinfo.php?id=2">6BL0001 ekonomické a právne aspekty podnikania</a></td><td></td></tr>
      <tr><td>6BL0001 ekonomické a právne aspekty podnikania</td><td><a target="tmoodle" href="https://moodle.uniza.sk/course/view.php?id=2">Moodle</a></td></tr>
    </table></td></tr></table>
  `);

  assert.equal(parsed.winter.length, 1);
  assert.equal(parsed.summer.length, 1);
  assert.equal(parsed.summer[0].code, "6BL0001");
  assert.equal(parsed.summer[0].name, "Ekonomické a právne aspekty podnikania");
  assert.equal(parsed.summer[0].infoHref, "planinfo.php?id=2");
  assert.equal(parsed.summer[0].moodleHref, "https://moodle.uniza.sk/course/view.php?id=2");
});

test("AIVS grade dates map to the correct academic year", () => {
  assert.equal(getAcademicYearStartFromSlovakDate("22.9.2025"), 2025);
  assert.equal(getAcademicYearStartFromSlovakDate("16.2.2026"), 2025);
  assert.equal(getAcademicYearStartFromSlovakDate("31.8.2026"), 2025);
  assert.equal(getAcademicYearStartFromSlovakDate("1.9.2026"), 2026);
  assert.equal(getAcademicYearStartFromSlovakDate("31.2.2026"), null);
  assert.equal(getAcademicYearStartFromSlovakDate(""), null);
});

test("AIVS assessment courses use the credit grade column", () => {
  assert.deepEqual(
    selectAivsGradeResult("H", "14.1.2026", "A", "", ""),
    { date: "14.1.2026", grade: "A" },
  );
  assert.deepEqual(
    selectAivsGradeResult("S", "10.1.2026", "A", "28.1.2026", "B"),
    { date: "28.1.2026", grade: "B" },
  );
  assert.deepEqual(
    selectAivsGradeResult("S", "10.1.2026", "A", "", ""),
    { date: "", grade: "—" },
  );
});

test("AIVS cumulative grade tables keep repeated subjects in their own year", () => {
  assert.equal(
    getAivsResultsTableYear("Akademický rok 2026 / 2027 5ZYI24 - informatika"),
    2026,
  );
  assert.equal(
    getAivsResultsTableYear("Akademický rok 2025 / 2026 5ZYI14 - informatika"),
    2025,
  );
  assert.equal(getAivsResultsTableYear("Akademický rok 2026 / 2028"), null);
});

test("Instagram canteen captions are parsed into dated menu sections", () => {
  const menu = parseInstagramMenuCaption(`DENNÉ MENU
Pondelok 14.9.2026

Polievka
Pohronská
Menu I
Vyprážaný kurací gordon bleu, pučené zemiaky, uhorkový šalát
Menu III
Domáce zemiakové placky, zakysanka
Pult FCC osmička
Vyprážaný syr, hranolky, tatárska omáčka, zelenina
Menu IX
Bravčová panenka, pikantná omáčka, ryža

Prajeme Vám dobrú chuť.`, "https://www.instagram.com/p/example/");

  assert.equal(menu?.date, "2026-09-14");
  assert.equal(menu?.sections.length, 5);
  assert.deepEqual(menu?.sections[2], {
    name: "Menu III",
    items: ["Domáce zemiakové placky, zakysanka"],
  });
  assert.equal(menu?.permalink, "https://www.instagram.com/p/example/");
  assert.deepEqual(menu?.images, []);
});

test("Instagram crawler data keeps every carousel image in order", () => {
  const payload = {
    if_not_gated_logged_out: {
      id: "post-1",
      media_type: 8,
      taken_at: 1_790_150_400,
      user: { username: "menzazilina" },
      caption: { text: "Streda 23.9.2026\nMenu I\nJedlo" },
      carousel_media: [
        { image_versions2: { candidates: [{ url: "https://cdn.example/first-original.jpg" }, { url: "https://cdn.example/first-p1080x1080.jpg" }] } },
        { image_versions2: { candidates: [{ url: "https://cdn.example/second-original.jpg" }, { url: "https://cdn.example/second-p1080x1080.jpg" }] } },
      ],
    },
  };
  const html = `<script>{"xig_polaris_media":${JSON.stringify(payload)},"after":{"escaped":"}\\\""}}</script>`;
  const post = parseInstagramBotHtml(html, "https://www.instagram.com/p/example/", "menzazilina");

  assert.deepEqual(post?.images, [
    "https://cdn.example/first-p1080x1080.jpg",
    "https://cdn.example/second-p1080x1080.jpg",
  ]);
  assert.equal(post?.caption, "Streda 23.9.2026\nMenu I\nJedlo");
});

test("Instagram JSON extraction handles braces and escaped quotes inside strings", () => {
  const source = 'before {"caption":"menu } \\\"today\\\"","nested":{"ok":true}} after';
  const json = extractBalancedJson(source, source.indexOf("{"));
  assert.deepEqual(JSON.parse(json), { caption: 'menu } "today"', nested: { ok: true } });
});

test("Instagram profile data discovers new post links without hardcoded shortcodes", () => {
  const profile = { username: "menzazilina" };
  const timeline = {
    edges: [{
      node: {
        pk: "3992432929376479487",
        caption: { text: "DENNÉ MENU\nStreda 23.9.2026\nMenu I\nJedlo" },
        image_versions2: { candidates: [{ url: "https://cdn.example/cover.jpg" }] },
        carousel_media: [
          { image_versions2: { candidates: [{ url: "https://cdn.example/one.jpg" }] } },
          { image_versions2: { candidates: [{ url: "https://cdn.example/two.jpg" }] } },
        ],
      },
    }],
  };
  const html = `<script>{"xig_user_by_igid_v2":${JSON.stringify(profile)},"polaris_timeline_connection":${JSON.stringify(timeline)}}</script>`;
  const posts = parseInstagramProfileBotHtml(html, "menzazilina");

  assert.equal(instagramShortcodeFromMediaId("3992432929376479487"), "Ddn-JixDqj_");
  assert.equal(posts[0]?.permalink, "https://www.instagram.com/p/Ddn-JixDqj_/");
  assert.deepEqual(posts[0]?.images, ["https://cdn.example/one.jpg", "https://cdn.example/two.jpg"]);
});

test("Instagram background checks follow Bratislava lunch hours across DST", () => {
  assert.equal(isBratislavaInstagramWatchWindow(new Date("2026-09-23T06:59:00Z")), false);
  assert.equal(isBratislavaInstagramWatchWindow(new Date("2026-09-23T07:00:00Z")), true);
  assert.equal(isBratislavaInstagramWatchWindow(new Date("2026-09-23T11:30:00Z")), true);
  assert.equal(isBratislavaInstagramWatchWindow(new Date("2026-09-23T11:31:00Z")), false);
  assert.equal(isBratislavaInstagramWatchWindow(new Date("2026-01-15T08:00:00Z")), true);
  assert.equal(isBratislavaInstagramWatchWindow(new Date("2026-01-15T12:30:00Z")), true);
});

test("schedule progress is shown only for the currently selected day", () => {
  const duringClass = new Date("2026-03-09T09:30:00Z"); // 10:30 in Bratislava

  assert.deepEqual(getScheduleTiming("10:00", "11:00", duringClass, false), {
    isLive: false,
    progress: 0,
    minsLeft: 0,
  });
  assert.deepEqual(getScheduleTiming("10:00", "11:00", duringClass, true), {
    isLive: true,
    progress: 50,
    minsLeft: 30,
  });
});

test("schedule day and class time use the Bratislava timezone", () => {
  const mondayAfterDst = new Date("2026-04-06T08:30:00Z"); // 10:30 CEST

  assert.equal(getBratislavaDayIndex(mondayAfterDst), 1);
  assert.equal(getScheduleTiming("10:00", "11:00", mondayAfterDst, true).isLive, true);
});

test("subject info URLs are restricted to the official AIVS endpoint", () => {
  assert.equal(
    resolveSubjectInfoUrl("planinfo.php?id=42"),
    "https://vzdelavanie.uniza.sk/vzdelavanie/planinfo.php?id=42",
  );
  assert.equal(resolveSubjectInfoUrl("https://attacker.example/planinfo.php"), null);
  assert.equal(
    resolveSubjectInfoUrl("https://vzdelavanie.uniza.sk.attacker.example/vzdelavanie/planinfo.php"),
    null,
  );
  assert.equal(resolveSubjectInfoUrl("https://vzdelavanie.uniza.sk/moodle/course/view.php?id=1"), null);
});

test("Moodle links stay on approved UNIZA paths", () => {
  assert.equal(
    resolveMoodleUrl("https://vzdelavanie.uniza.sk/moodle/course/view.php?id=1"),
    "https://vzdelavanie.uniza.sk/moodle/course/view.php?id=1",
  );
  assert.equal(
    resolveMoodleUrl("https://moodle.uniza.sk/course/view.php?id=361"),
    "https://moodle.uniza.sk/course/view.php?id=361",
  );
  assert.equal(resolveMoodleUrl("https://moodle.uniza.sk/course/view.php"), null);
  assert.equal(resolveMoodleUrl("https://moodle.uniza.sk/login/index.php"), null);
  assert.equal(resolveMoodleUrl("javascript:alert(1)"), null);
  assert.equal(resolveMoodleUrl(""), null);
  assert.equal(resolveMoodleUrl("   "), null);
  assert.equal(resolveMoodleUrl("https://example.com/moodle/course/view.php?id=1"), null);
  assert.equal(resolveMoodleUrl("https://moodle.uniza.sk.attacker.example/course/view.php?id=1"), null);
});

test("student mail fallback points to the official direct webmail", () => {
  assert.equal(UNIZA_URLS.studentMail, "https://webmail.stud.uniza.sk/");
});

test("exam action URLs are restricted to the official AIVS terms endpoint", () => {
  assert.equal(
    resolveExamTermsUrl("terminy_s.php?pid=register-7"),
    "https://vzdelavanie.uniza.sk/vzdelavanie/terminy_s.php?pid=register-7",
  );
  assert.equal(resolveExamTermsUrl("terminy_s.php"), null);
  assert.equal(resolveExamTermsUrl("https://example.com/vzdelavanie/terminy_s.php?pid=register-7"), null);
  assert.equal(resolveExamTermsUrl("javascript:alert(1)"), null);
});

test("academic year changes on 1 September in Bratislava", () => {
  assert.equal(getAcademicYear(new Date("2026-08-31T12:00:00Z")), "2025/2026");
  assert.equal(getAcademicYear(new Date("2026-09-01T12:00:00Z")), "2026/2027");
});

test("WebKredit account model exposes a numeric ISIC balance", () => {
  const parsed = parseWebKreditInfoHtml(`
    <div id="app"></div>
    <script>window.wkIndexModel={"model":{"user":{"name":"Test Student"},"balance":{"balance":7.60}}};</script>
  `);
  assert.deepEqual(parsed, { balance: 7.6, name: "Test Student" });
  assert.deepEqual(
    parseWebKreditInfoHtml('<script>window.wkIndexModel={"model":{"user":{"fullName":"Student"},"balance":{"balance":"0,00"}}};</script>'),
    { balance: 0, name: "Student" },
  );
  assert.equal(parseWebKreditInfoHtml('<script>window.wkIndexModel={"model":{"user":null}};</script>'), null);
});

test("AIVS academic year selector is parsed from the upstream options", () => {
  const parsed = parseAcademicYears(`
    <select name="ra">
      <option value="2026" selected>2026 / 2027</option>
      <option value="2025">2025 / 2026</option>
      <option value="2024">2024 / 2025</option>
    </select>
  `);

  assert.equal(parsed.selectedStartYear, 2026);
  assert.deepEqual(parsed.options, [
    { startYear: 2026, label: "2026/2027" },
    { startYear: 2025, label: "2025/2026" },
    { startYear: 2024, label: "2024/2025" },
  ]);
});

test("WebKredit dates use Bratislava midnight across daylight-saving time", () => {
  assert.equal(localDateToUtcIso("2026-09-01"), "2026-08-31T22:00:00.000Z");
  assert.equal(localDateToUtcIso("2026-12-01"), "2026-11-30T23:00:00.000Z");
  assert.equal(getBratislavaDateKey("2026-08-31T22:00:00.000Z"), "2026-09-01");
  assert.deepEqual(listDateKeys("2026-12-30", 4), [
    "2026-12-30",
    "2026-12-31",
    "2027-01-01",
    "2027-01-02",
  ]);
});

test("current public WebKredit menu shape parses without an authenticated session", () => {
  const days = parseWebKreditMenu({
    groups: [{
      date: "2026-08-31T22:00:00.0000000Z",
      mealKindName: "Obed",
      rows: [{
        item: {
          date: "2026-08-31T22:00:00.0000000Z",
          canteenId: 1,
          mealKindId: 2,
          altId: 1,
          mealKindName: "Obed",
          mealName: "Kuracie stehno na paprike",
          mealSize: "350 g",
          price: 0,
          currency: "€",
          allergens: "lepok, mlieko",
          show: true,
        },
      }],
    }],
  });

  assert.equal(days.length, 1);
  assert.equal(days[0].date, "2026-09-01");
  assert.equal(days[0].groups[0].items[0].mealName, "Kuracie stehno na paprike");
  assert.equal(days[0].groups[0].items[0].allergens, "lepok, mlieko");
  assert.equal(days[0].groups[0].items[0].price, "");
  assert.equal(days[0].groups[0].items[0].id, "1-2026-09-01-2-1");
});

test("legacy WebKredit array shape and canteen catalogue stay supported", () => {
  const days = parseWebKreditMenu([{
    groups: [{
      date: "2026-11-30T23:00:00.000Z",
      mealKindName: "Obed",
      rows: [{ item: {
        date: "2026-11-30T23:00:00.000Z",
        canteenId: 3,
        altId: 4,
        mealName: "Fit menu",
        price: 2.5,
        currency: "€",
        allergens: ["lepok", "orechy"],
      } }],
    }],
  }]);
  const catalogue = parseWebKreditCanteens({
    canteenId: 1,
    canOrder: true,
    message: "Prevádzka je zatvorená",
    canteens: [
      { id: 1, name: "Nová Menza", code: "NM" },
      { id: 3, name: "Fakulta riadenia a inf.", code: "FRI" },
    ],
  });

  assert.equal(days[0].groups[0].items[0].price, "2,50 €");
  assert.equal(days[0].groups[0].items[0].allergens, "lepok, orechy");
  assert.equal(catalogue.canteens.length, 2);
  assert.equal(catalogue.selectedCanteenId, 1);
  assert.equal(catalogue.message, "Prevádzka je zatvorená");
  assert.equal(catalogue.canOrder, true);
});

test("WebKredit repeated menu rows are shown only once", () => {
  const repeatedRow = {
    item: {
      date: "2026-08-31T22:00:00.0000000Z",
      canteenId: 1,
      mealKindId: 2,
      altId: 1,
      mealKindName: "Obed",
      mealName: "Denné menu",
      show: true,
    },
  };
  const days = parseWebKreditMenu({
    groups: [{
      date: "2026-08-31T22:00:00.0000000Z",
      mealKindName: "Obed",
      rows: [repeatedRow, repeatedRow],
    }],
  });

  assert.equal(days[0].groups[0].items.length, 1);
});

test("WebKredit menu exposes order state and optional composite choices", () => {
  const [day] = parseWebKreditMenu({ groups: [{
    date: "2026-09-04T22:00:00.000Z",
    mealKindName: "Obed",
    rows: [{
      item: { date: "2026-09-04T22:00:00.000Z", canteenId: 1, mealKindId: 2, altId: 3, mealName: "Mix", state: 0, orderInAdvance: true, countAvailable: 8 },
      composites: { maxWeight: 350, items: [{ id: 11, altId: 1, name: "Ryža" }] },
    }],
  }] });
  const item = day.groups[0].items[0];
  assert.equal(item.canOrder, true);
  assert.equal(item.orderInAdvance, true);
  assert.equal(item.countAvailable, 8);
  assert.equal(item.compositeMaxWeight, 350);
  assert.deepEqual(item.composites, [{ id: 11, alternative: 1, name: "Ryža" }]);
});

test("WebKredit orders preserve only capabilities returned by the server", () => {
  const orders = parseWebKreditOrders({ items: [{ order: {
    id: 42, date: "2026-09-05T22:00:00.000Z", mealKindId: 2, mealKind: "Obed", alternative: 1,
    name: "Menu", canteenId: 3, canteen: "FRI", count: 1, canCancel: true, canChangeAlt: false, canChangeCanteen: true,
  }, alternatives: [{ id: 1, name: "Menu" }], canteens: [{ id: 3, name: "FRI", code: "FRI" }] }] });
  assert.equal(orders[0].id, "42");
  assert.equal(orders[0].canCancel, true);
  assert.equal(orders[0].canChangeAlternative, false);
  assert.equal(orders[0].canChangeCanteen, true);
});

test("WebKredit operation codes are normalized", () => {
  assert.deepEqual(parseWebKreditOperation({ results: [{ validationResult: 0, orderResult: 0, isSuccessful: true }] }), { successful: true, code: "success" });
  assert.deepEqual(parseWebKreditOperation({ results: [{ validationResult: 0, orderResult: 99993, isSuccessful: false }] }), { successful: false, code: "insufficient_funds" });
  assert.deepEqual(parseWebKreditOperation({ results: [{ validationResult: 43, orderResult: 0, isSuccessful: false }] }), { successful: false, code: "ordering_closed" });
});

test("AIVS exam terms parse data and expose only direct allowed actions", () => {
  const terms = parseAivsExamTerms(`<table>
    <tr><td>15.01.2027 / 09:00</td><td>RC006</td><td>Doc. Test</td><td>24</td><td>9</td><td>riadny termín</td><td>Bring ISIC</td><td><a href="terminy_s.php?pid=register-7"><img title="Prihlásenie na termín"></a><a href="terminy_s.php?pid=detail-7"><img title="Informácie o termíne"></a></td></tr>
    <tr><td>16.01.2027 / 09:00</td><td>RC006</td><td>Doc. Test</td><td>24</td><td>24</td><td>riadny termín</td><td></td><td><a href="javascript: alert('Kapacita termínu naplnená!');"><img title="Prihlásenie na termín"></a><a href="terminy_s.php?pid=detail-8"><img title="Informácie o termíne"></a></td></tr>
  </table>`, "Logické systémy", "6BI0019", 2026, "terminy_s.php?pid=list");
  assert.equal(terms.length, 2);
  assert.equal(terms[0].id, "detail-7");
  assert.equal(terms[0].canRegister, true);
  assert.equal(terms[1].canRegister, false);
  assert.equal(terms[0].capacity, 24);
  assert.equal(terms[0].occupied, 9);
});

test("ICS export uses Bratislava local time, stable IDs, and escaped text", () => {
  const calendar = createIcsCalendar([{ uid: "exam-42", title: "Math, exam", date: "2027-01-15", timeStart: "09:00", timeEnd: "10:00", location: "RC006", description: "Line 1\nLine 2" }]);
  assert.match(calendar, /DTSTART;TZID=Europe\/Bratislava:20270115T090000/);
  assert.match(calendar, /SUMMARY:Math\\, exam/);
  assert.match(calendar, /DESCRIPTION:Line 1\\nLine 2/);
  assert.match(calendar, /UID:[a-f0-9]+@uniza-student/);
});

test("ICS export gives events without an end time a one-hour duration", () => {
  const calendar = createIcsCalendar([{ uid: "exam-midnight", title: "Late exam", date: "2027-01-15", timeStart: "23:30" }]);
  assert.match(calendar, /DTSTART;TZID=Europe\/Bratislava:20270115T233000/);
  assert.match(calendar, /DTEND;TZID=Europe\/Bratislava:20270116T003000/);
});

test("library print estimate follows the 2026 price list", async () => {
  const { estimatePrintPrice } = await import("./library.ts");
  const bw = estimatePrintPrice({ pages: 11, copies: 2, format: "A4", color: "bw", duplex: true, binding: "none", laminate: false });
  assert.equal(bw.sheets, 12);
  assert.equal(bw.total, 2.2);
  const color = estimatePrintPrice({ pages: 3, copies: 1, format: "A3", color: "color", duplex: false, binding: "comb", laminate: true });
  assert.equal(color.print, 2.1);
  assert.equal(color.total, 2.1 + 2 + 4.5);
  assert.equal(estimatePrintPrice({ pages: 500, copies: 0, format: "A4", color: "bw", duplex: false, binding: "strip", laminate: false }).sheets, 100);
  assert.ok(estimatePrintPrice({ pages: 1, copies: 1, format: "A4", color: "bw", duplex: false, binding: "strip", laminate: false }).needsConfirmation);
});

test("library status uses Žilina time and announced holiday hours", async () => {
  const { libraryStatus } = await import("./library.ts");
  assert.deepEqual(libraryStatus(new Date("2026-12-17T09:00:00Z")), { state: "open", closesAt: "18:00", exception: false });
  assert.deepEqual(libraryStatus(new Date("2026-12-18T06:30:00Z")), { state: "opens-later", opensAt: "08:00", exception: false });
  assert.deepEqual(libraryStatus(new Date("2026-12-18T14:30:00Z")), { state: "closed", exception: false });
  assert.deepEqual(libraryStatus(new Date("2026-12-22T10:30:00Z")), { state: "open", closesAt: "12:00", exception: true });
  assert.deepEqual(libraryStatus(new Date("2026-12-28T10:00:00Z")), { state: "closed", exception: true, closedUntil: "2027-01-06" });
  assert.deepEqual(libraryStatus(new Date("2026-12-19T10:00:00Z")), { state: "closed", exception: false, closedUntil: undefined });
});

test("AIVS sign-up uses terminy_uid links, scripted sign-out and row colours", () => {
  const terms = parseAivsExamTerms(`<table class="SRH-inp2 tien"><tbody>
    <tr class="hdr6a"><td>Dátum/čas</td><td>Miestnosť</td><td>Skúšajúci</td><td>Kapacita</td><td>Počet <br>prihlásených</td><td>Typ</td><td>Poznámka</td><td></td></tr>
    <tr style="background-color: #D0FFD0; height: 20pt;"><td>10.01.2027 / 09:00</td><td>ONLINE</td><td>T. Test</td><td>200</td><td>89</td><td>riadny termín</td><td></td><td><a href="javascript:odhlasenie('OS0xLTAtMg==');"><img src="img/ikony/termin_zrus.gif" title="Odhlásenie z termínu"></a><a href="terminy_s.php?pid=My0xLS0y"><img title="Informácie o termíne"></a></td></tr>
    <tr><td>18.01.2027 / 09:00</td><td>RB052</td><td>O. Test</td><td>20</td><td>19</td><td>riadny termín</td><td></td><td><a href="terminy_uid.php?pid=OS0xLTEtMw=="><img src="img/ikony/termin_oprava.gif" title="Prihlásenie na termín"></a><a href="terminy_s.php?pid=My0xLS0z"><img title="Informácie o termíne"></a></td></tr>
    <tr><td>21.09.2026 / 08:00</td><td>RA222</td><td>P. Test</td><td>22</td><td>22</td><td>cvičenie</td><td>Pondelok 08:00–10:00</td><td><a href="javascript: alert('Kapacita termínu naplnená!');"><img title="Prihlásenie na termín"></a><a href="terminy_s.php?pid=My0xLS00"><img title="Informácie o termíne"></a></td></tr>
    <tr><td>16.12.2026 / 16:12</td><td>AR1A3</td><td>V. Test</td><td>40</td><td>27</td><td>zápočet</td><td></td><td><a href="javascript: alert('Uzávierka termínu: 16.12.2026 08:00');"><img title="Prihlásenie na termín"></a><a href="terminy_s.php?pid=My0xLS01"><img title="Informácie o termíne"></a></td></tr>
    <tr style="background-color: #FFD0D0; height: 20pt;"><td>11.01.2027 / 10:00</td><td>AC203</td><td>V. Test</td><td>9</td><td>0</td><td>riadny termín</td><td></td><td>Termín zrušený</td></tr>
  </tbody></table>`, "Číslicové počítače", "6BI0001", 2026, "terminy_s.php?pid=MS0x");

  assert.equal(terms.length, 4, "cancelled terms are dropped");
  const [exercise, credit, registered, open] = terms;
  assert.equal(registered.registered, true);
  assert.equal(registered.canCancel, true);
  assert.equal(registered.actionHref, "terminy_uid.php?pid=OS0xLTAtMg%3D%3D");
  assert.equal(open.canRegister, true);
  assert.equal(open.registered, false);
  assert.equal(open.actionHref, "terminy_uid.php?pid=OS0xLTEtMw==");
  assert.equal(open.listUrl, "https://vzdelavanie.uniza.sk/vzdelavanie/terminy_s.php?pid=MS0x");
  assert.equal(exercise.kind, "exercise");
  assert.equal(exercise.closedReason, "full");
  assert.equal(exercise.canRegister, false);
  assert.equal(credit.kind, "credit");
  assert.equal(credit.closedReason, "deadline");
  assert.equal(credit.deadline, "16.12.2026 08:00");
});

test("exam action links accept only AIVS sign-up endpoints", () => {
  assert.equal(examActionHref("terminy_uid.php?pid=abc"), "terminy_uid.php?pid=abc");
  assert.equal(examActionHref("javascript:odhlasenie('abc=');"), "terminy_uid.php?pid=abc%3D");
  assert.equal(examActionHref("javascript: alert('Kapacita termínu naplnená!');"), "");
  assert.equal(examActionHref("https://example.com/terminy_uid.php?pid=abc"), "");
  assert.equal(resolveExamActionUrl("terminy_uid.php?pid=abc"), "https://vzdelavanie.uniza.sk/vzdelavanie/terminy_uid.php?pid=abc");
  assert.equal(resolveExamActionUrl("planinfo.php?pid=abc"), null);
  assert.equal(resolveExamActionUrl("https://example.com/vzdelavanie/terminy_uid.php?pid=abc"), null);
  assert.equal(examTermKind("Semestrálna práca"), "project");
  assert.equal(examTermKind("opravný termín"), "exam");
});

test("exam terms are grouped per subject with exercise sign-ups apart", () => {
  const base: ExamTerm = { id: "", academicYearStart: 2026, subject: "", subjectCode: "", date: "2027-01-11", time: "09:00", room: "", teacher: "", capacity: null, occupied: null, type: "", note: "", deadline: "", canRegister: false, canCancel: false, kind: "exam", registered: false, closedReason: "", listUrl: "" };
  const groups = groupExamTermsBySubject([
    { ...base, id: "1", subject: "Angličtina", subjectCode: "AJ", canRegister: true },
    { ...base, id: "2", subject: "SOJ", subjectCode: "SOJ", kind: "exercise", registered: true },
    { ...base, id: "3", subject: "Angličtina", subjectCode: "AJ", registered: true },
    { ...base, id: "4", subject: "SOJ", subjectCode: "SOJ", kind: "credit" },
  ]);
  assert.deepEqual(groups.map((group) => [group.subject, group.kind, group.terms.length]), [["Angličtina", "exam", 2], ["SOJ", "exercise", 1], ["SOJ", "exam", 1]]);
  assert.equal(groups[0].openCount, 1);
  assert.deepEqual(groups[0].registered.map((term) => term.id), ["3"]);
});

test("AIVS dormitory page exposes room, balance and allocation", () => {
  const info = parseAivsDorm(`<table id="id-tabulka-ubytovanie"><tr><td><h2 class="head2"><span id="ubyt-lng1">Základné údaje o ubytovaní na ŠD pre akademický rok </span>2026 / 2027</h2><br><table class="data tien"><tr class="hdr"><th><span id="ubyt-lng2">Blok:</span>A   </th><th><span id="ubyt-lng3">Izba:</span>703 <th><span id="ubyt-lng4">Ubytovanie od: </span>14.9.2026</th><th><span id="ubyt-lng5"> do: </span>30.6.2027</th><th><span id="ubyt-lng6">K dátumu </span>31.12.2026<span id="ubyt-lng7"> je predpísaná suma: </span>252 €</th><th><span id="ubyt-lng8">Dosiaľ uhradené: </span>189,50 €</th><th><span id="ubyt-lng9">Rozdiel je: </span>62,50 €</table><h2 class="head2"><span id="ubyt-lng10">Údaje o prideľovaní</span>2026 / 2027</h2><table><tr class="hdr"><th><span id="ubyt-lng14">ubytovanie nie je pridelené</span><th><span id="ubyt-lng15">Body za:</span></th><th><span id="ubyt-lng16">Priemer: </span>507.5<th><span id="ubyt-lng17">Vzdialenosť: </span>400</table></td></tr></table>`);
  assert.ok(info);
  assert.equal(info.academicYear, "2026 / 2027");
  assert.equal(info.block, "A");
  assert.equal(info.room, "703");
  assert.equal(info.from, "14.9.2026");
  assert.equal(info.to, "30.6.2027");
  assert.equal(info.dueDate, "31.12.2026");
  assert.equal(info.prescribed, 252);
  assert.equal(info.paid, 189.5);
  assert.equal(info.difference, 62.5);
  assert.equal(info.allocation, "none");
  assert.deepEqual(info.points, [{ label: "Priemer", value: "507.5" }, { label: "Vzdialenosť", value: "400" }]);
  assert.equal(guessDormCampus(info), "vd");
  assert.equal(guessDormCampus({ block: "H3", allocation: null }), "hliny");
  assert.equal(parseAivsDorm("<html><body>Prihlásenie</body></html>"), null);
});

test("appliance total adds monthly fees in cents", async () => {
  const { monthlyApplianceTotal } = await import("./dorm.ts");
  assert.equal(monthlyApplianceTotal(["fridge", "kettle", "computer"]), 8.6);
  assert.equal(monthlyApplianceTotal(["unknown"]), 0);
});

test("exam sign-out counts as done only when the term is no longer the student's", () => {
  assert.equal(isExamChangeConfirmed({ registered: false, canCancel: false }, "cancel"), true);
  assert.equal(isExamChangeConfirmed({ registered: true, canCancel: false }, "cancel"), false);
  assert.equal(isExamChangeConfirmed({ registered: false, canCancel: true }, "cancel"), false);
  assert.equal(isExamChangeConfirmed({ registered: true, canCancel: false }, "register"), true);
  assert.equal(isExamChangeConfirmed({ registered: false, canCancel: false }, "register"), false);
});

import { getSeasonalNotice } from "./academic-calendar.ts";

test("winter break notice shows from the end of week 13 until the exam period starts (Bratislava time)", () => {
  assert.equal(getSeasonalNotice(new Date("2026-12-17T12:00:00Z")), null);
  assert.equal(getSeasonalNotice(new Date("2026-12-18T12:00:00Z"))?.daysUntilSession, 24);
  assert.equal(getSeasonalNotice(new Date("2027-01-10T21:00:00Z"))?.daysUntilSession, 1);
  assert.equal(getSeasonalNotice(new Date("2027-01-10T23:30:00Z")), null);
});

import { readNoticeDismissed, writeNoticeDismissed } from "./academic-calendar.ts";

test("notice dismissal survives blocked storage instead of throwing during render", () => {
  const blocked = () => { throw new DOMException("denied", "SecurityError"); };
  assert.equal(readNoticeDismissed(blocked, "k"), false);
  assert.equal(writeNoticeDismissed(blocked, "k"), false);
  const map = new Map<string, string>();
  const store = { getItem: (key: string) => map.get(key) ?? null, setItem: (key: string, value: string) => { map.set(key, value); } };
  assert.equal(writeNoticeDismissed(() => store, "k"), true);
  assert.equal(readNoticeDismissed(() => store, "k"), true);
});

test("calendar export adds phone reminders before signed-up terms", async () => {
  const { createIcsCalendar } = await import("./calendar.ts");
  const ics = createIcsCalendar([{ uid: "x", title: "Manažment 1", date: "2027-01-11", timeStart: "14:00", alarmsMinutesBefore: [1440, 60] }]);
  assert.match(ics, /BEGIN:VALARM\r\nACTION:DISPLAY\r\nDESCRIPTION:Manažment 1\r\nTRIGGER:-PT1440M\r\nEND:VALARM/);
  assert.match(ics, /TRIGGER:-PT60M/);
});
