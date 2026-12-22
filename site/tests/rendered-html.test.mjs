import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("finished site metadata replaces starter preview", async () => {
  const [page, layout, shell, packageJson, viteConfig] = await Promise.all([
    readFile(new URL("../app/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/layout.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/components/AppShell.tsx", import.meta.url), "utf8"),
    readFile(new URL("../package.json", import.meta.url), "utf8"),
    readFile(new URL("../vite.config.ts", import.meta.url), "utf8"),
  ]);
  assert.match(page, /综合机会地图/);
  assert.match(shell, /APP PORTFOLIO/);
  assert.match(layout, /APP 选品驾驶舱/);
  assert.doesNotMatch(page, /SkeletonPreview|codex-preview/);
  assert.doesNotMatch(packageJson, /react-loading-skeleton/);
  assert.match(viteConfig, /hostingConfigPath/);
  assert.match(viteConfig, /sites-plugin-local-fallback/);
});

test("dashboard exposes the decision surface and accessible next actions", async () => {
  const [page, css] = await Promise.all([
    readFile(new URL("../app/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/globals.css", import.meta.url), "utf8"),
  ]);
  assert.match(page, /组合数据总览/);
  assert.match(page, /OPPORTUNITY MAP/);
  assert.match(page, /DECISION QUEUE/);
  assert.match(page, /ATTENTION/);
  assert.match(page, /ROUTE PULSE/);
  assert.match(page, /启动一次选品/);
  assert.match(page, /时间范围/);
  assert.match(page, /近 30 天/);
  assert.match(page, /近 90 天/);
  assert.match(page, /数据更新时间/);
  assert.match(page, /全量机会/);
  assert.match(page, /aria-label="组合数据总览"/);
  assert.match(page, /href=\{`\/candidates\?productForm=\$\{form\}`\}/);
  assert.match(css, /\.map-grid\{display:grid/);
  assert.match(css, /@media\(max-width:620px\)\{\.map-grid,\.route-pulse-grid\{grid-template-columns:1fr\}/);
});

test("report repository preserves route and package boundaries", async () => {
  const source = await readFile(new URL("../lib/reports.ts", import.meta.url), "utf8");
  assert.match(source, /ROUTE_SELECTED/);
  assert.match(source, /READY_FOR_BENCH/);
  assert.match(source, /route_score/);
  assert.match(source, /相同报告ID已经存在/);
});

test("pure research has a separate archive and never leaks into selection workflow", async () => {
  const [shell, reportsPage, researchPage, researchDetail, reportDetail, repository, publisher] = await Promise.all([
    readFile(new URL("../app/components/AppShell.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/reports/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/research/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/research/[id]/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/reports/[id]/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../lib/reports.ts", import.meta.url), "utf8"),
    readFile(new URL("../lib/feishu.ts", import.meta.url), "utf8"),
  ]);
  assert.match(shell, /调查报告/);
  assert.match(reportsPage, /report\.status !== "research"/);
  assert.match(researchPage, /report\.status === "research"/);
  assert.match(researchPage, /不会自动进入候选总表、资料包或开发排期/);
  assert.match(researchDetail, /调查完成，不等于强制入选/);
  assert.doesNotMatch(researchDetail, /RouteMark/);
  assert.match(reportDetail, /redirect\(`\/research\/\$\{id\}`\)/);
  assert.match(repository, /r\.status != 'research'/);
  assert.match(publisher, /纯调查 · 参考对象/);
  assert.match(publisher, /`\/research\/\$\{report\.id\}`/);
});

test("candidate ledger exposes archive filters without cross-route ranking", async () => {
  const [page, shell, repository, css] = await Promise.all([
    readFile(new URL("../app/candidates/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/components/AppShell.tsx", import.meta.url), "utf8"),
    readFile(new URL("../lib/reports.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/globals.css", import.meta.url), "utf8"),
  ]);
  assert.match(shell, /选品总表/);
  assert.match(page, /报告期/);
  assert.match(page, /发现路线/);
  assert.match(page, /选品决策/);
  assert.match(page, /资料包/);
  assert.match(page, /<span>编号<\/span>/);
  assert.match(page, /String\(index \+ 1\)\.padStart\(3, "0"\)/);
  assert.match(repository, /ORDER BY r\.published_at DESC, c\.route ASC, c\.route_rank ASC/);
  assert.match(css, /\.selection-library-layout \{ display: block/);
  assert.match(css, /grid-template-columns: repeat\(12, minmax\(0, 1fr\)\)/);
  assert.match(css, /grid-template-columns: 72px 200px minmax\(360px, \.95fr\)/);
  assert.match(page, /item\.reportTitle/);
});

test("readability pass keeps report text legible and mobile rows adaptive", async () => {
  const [css, shell] = await Promise.all([
    readFile(new URL("../app/globals.css", import.meta.url), "utf8"),
    readFile(new URL("../app/components/AppShell.tsx", import.meta.url), "utf8"),
  ]);
  assert.match(css, /\.candidate-table-row p \{ font-size: 14px/);
  assert.match(css, /\.candidate-name strong \{ font-size: 15px/);
  assert.match(css, /\.candidate-table-row \{\s*min-width: 0/);
  assert.match(css, /\.selection-table \{ min-width: 0/);
  assert.match(css, /\.filter-field select, \.filter-field input \{[\s\S]*font-size: 14px/);
  assert.match(css, /\.selection-product-copy \.product-title-link \{ font-size: 17px/);
  assert.match(css, /\.selection-opportunity p \{ margin: 0; font-size: 15px/);
  assert.match(css, /\.selection-table-row small \{ color: #566478; font-size: 12px/);
  assert.match(shell, /skip-link/);
});

test("every candidate can render a uniform icon and clickable reference apps", async () => {
  const [visual, report, ledger, repository, migration] = await Promise.all([
    readFile(new URL("../app/components/ProductVisual.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/reports/[id]/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/candidates/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../lib/reports.ts", import.meta.url), "utf8"),
    readFile(new URL("../drizzle/0001_fuzzy_bug.sql", import.meta.url), "utf8"),
  ]);
  assert.match(visual, /width=\{compact \? 34 : 42\}/);
  assert.match(visual, /target="_blank"/);
  assert.match(visual, /reference\.storeUrl \?\? reference\.url/);
  assert.match(visual, /App Store/);
  assert.match(visual, /Google Play/);
  assert.match(visual, /referenceKindLabel/);
  assert.match(report, /ReferenceLinks/);
  assert.match(ledger, /ProductIcon/);
  assert.match(repository, /references必须包含1–5个/);
  assert.match(migration, /reference_apps/);
});

test("reference objects can expose verified APK download sources", async () => {
  const [types, repository, visual, publisher, schema, worker] = await Promise.all([
    readFile(new URL("../lib/types.ts", import.meta.url), "utf8"),
    readFile(new URL("../lib/reports.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/components/ProductVisual.tsx", import.meta.url), "utf8"),
    readFile(new URL("../lib/feishu.ts", import.meta.url), "utf8"),
    readFile(new URL("../../schemas/website-report.schema.json", import.meta.url), "utf8"),
    readFile(new URL("../scripts/selection-worker.mjs", import.meta.url), "utf8"),
  ]);
  assert.match(types, /apkDownloads\?: ApkDownload\[\]/);
  assert.match(repository, /validateApkDownloads/);
  assert.match(repository, /必须使用HTTPS/);
  assert.match(visual, /APK下载/);
  assert.match(visual, /apk-download-link/);
  assert.match(publisher, /APK ·/);
  assert.ok("apkDownloads" in JSON.parse(schema).properties.candidates.items.properties.references.items.properties);
  assert.match(worker, /apkDownloads/);
  assert.match(worker, /APKMirror/);
});

test("real runs expose verified package downloads without demo seed data", async () => {
  const [generatedText, packagePage, repository, cleanupMigration] = await Promise.all([
    readFile(new URL("../lib/generated-reports.json", import.meta.url), "utf8"),
    readFile(new URL("../app/packages/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../lib/reports.ts", import.meta.url), "utf8"),
    readFile(new URL("../drizzle/0006_clear_demo_seed.sql", import.meta.url), "utf8"),
  ]);
  const generated = JSON.parse(generatedText);
  const candidates = generated.flatMap((entry) => entry.candidates);
  assert.equal(generated.length, 5);
  assert.equal(candidates.length, 38);
  const references = candidates.flatMap((candidate) => candidate.references);
  assert.ok(references.filter((reference) => reference.storeUrl).length >= 50);
  assert.ok(references.every((reference) => "store" in reference && "storeUrl" in reference));
  assert.ok(references.every((reference) => "kind" in reference));
  assert.ok(references.every((reference) =>
    reference.storeUrl === null
      || /^https:\/\/(apps\.apple\.com|play\.google\.com)\//.test(reference.storeUrl),
  ));
  for (const candidate of candidates) {
    assert.match(candidate.titleZh, /[\u3400-\u9fff]/);
    assert.ok(candidate.references.every((reference) => /[\u3400-\u9fff]/.test(reference.nameZh)));
  }
  for (const candidate of candidates.filter((item) => item.decision === "ROUTE_SELECTED")) {
    assert.equal(candidate.packageStatus, "READY_FOR_BENCH");
    assert.match(candidate.packageUrl, /^\/packages\/.+\.zip$/);
    assert.match(candidate.packageSha256, /^[0-9a-f]{64}$/);
  }
  assert.match(packagePage, /下载 ZIP/);
  assert.match(packagePage, /listCandidateArchive/);
  assert.match(packagePage, /全部已发布报告资料包/);
  assert.match(repository, /package_sha256/);
  assert.doesNotMatch(repository, /seedReport|seedCandidates/);
  assert.match(cleanupMigration, /demo-2026-W30/);
});

test("product and reference form taxonomy is visible and filterable", async () => {
  const [generatedText, types, taxonomy, visual, ledger, repository, migration] = await Promise.all([
    readFile(new URL("../lib/generated-reports.json", import.meta.url), "utf8"),
    readFile(new URL("../lib/types.ts", import.meta.url), "utf8"),
    readFile(new URL("../lib/taxonomy.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/components/ProductVisual.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/candidates/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../lib/reports.ts", import.meta.url), "utf8"),
    readFile(new URL("../drizzle/0005_absent_apocalypse.sql", import.meta.url), "utf8"),
  ]);
  const generated = JSON.parse(generatedText);
  const candidates = generated.flatMap((entry) => entry.candidates);
  assert.ok(candidates.every((candidate) => candidate.productForm));
  assert.ok(candidates.some((candidate) => candidate.productForm === "mobile_game"));
  assert.ok(candidates.some((candidate) => candidate.productForm === "web_app"));
  assert.ok(candidates.some((candidate) => candidate.productForm === "desktop_app"));
  assert.match(types, /ProductForm/);
  assert.match(taxonomy, /移动 App/);
  assert.match(taxonomy, /研究报告/);
  assert.match(visual, /product-form-badge/);
  assert.match(ledger, /name="productForm"/);
  assert.match(repository, /c\.product_form = \?/);
  assert.match(migration, /ADD `product_form`/);
});

test("English product and reference names keep a Chinese display name", async () => {
  const [types, localization, detail, visual, publisher, migration] = await Promise.all([
    readFile(new URL("../lib/types.ts", import.meta.url), "utf8"),
    readFile(new URL("../lib/localization.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/reports/[id]/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/components/ProductVisual.tsx", import.meta.url), "utf8"),
    readFile(new URL("../lib/feishu.ts", import.meta.url), "utf8"),
    readFile(new URL("../drizzle/0004_ancient_spencer_smythe.sql", import.meta.url), "utf8"),
  ]);
  assert.match(types, /titleZh: string/);
  assert.match(types, /nameZh: string/);
  assert.match(localization, /（\$\{normalizedChinese\}）/);
  assert.match(localization, /typeof chinese === "string"/);
  assert.match(localization, /if \(!normalizedEnglish\) return normalizedChinese/);
  assert.match(detail, /bilingualName\(item\.title, item\.titleZh\)/);
  assert.match(visual, /bilingualName\(reference\.name, reference\.nameZh\)/);
  assert.match(publisher, /bilingualName\(candidate\.title, candidate\.titleZh\)/);
  assert.match(migration, /title_zh/);
});

test("Feishu publishing is server-side, report-scoped, and idempotent", async () => {
  const [publisher, route, button, reportsPage, detailPage, migration] = await Promise.all([
    readFile(new URL("../lib/feishu.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/reports/[id]/feishu/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/components/FeishuPushButton.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/reports/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/reports/[id]/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../drizzle/0003_classy_mattie_franklin.sql", import.meta.url), "utf8"),
  ]);
  assert.match(publisher, /FEISHU_SELECTION_WEBHOOK_URL/);
  assert.match(publisher, /idempotency_key/);
  assert.match(publisher, /candidate\.references/);
  assert.match(publisher, /生产资料包/);
  assert.match(publisher, /查看完整选品报告/);
  assert.doesNotMatch(publisher, /buildAiStudioPrompt/);
  assert.doesNotMatch(publisher, /默认开工提示词/);
  assert.match(publisher, /新批量制作/);
  assert.doesNotMatch(button, /open-apis\/bot/);
  assert.match(route, /getChatGPTUser/);
  assert.match(button, /crypto\.randomUUID/);
  assert.match(reportsPage, /FeishuPushButton/);
  assert.match(detailPage, /FeishuPushButton/);
  assert.match(migration, /CREATE TABLE `feishu_pushes`/);
});

test("selection launcher stays within supported tasks and creates a queued request", async () => {
  const [page, route, shell] = await Promise.all([
    readFile(new URL("../app/selector/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/api/selection-requests/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/components/AppShell.tsx", import.meta.url), "utf8"),
  ]);
  assert.match(shell, /启动选品/);
  assert.match(page, /对话式要求/);
  assert.match(page, /启动选品/);
  assert.match(route, /MODES = new Set/);
  assert.match(route, /quantity < 1 \|\| quantity > 20/);
  assert.match(route, /status: "queued"/);
  assert.match(route, /selection_requests/);
});

test("game production is Codex-first and keeps release authority separate", async () => {
  const [registry, route, workerAuth, worker, projectRoute, projectWorkspace, selectionUpdate, selectionClaim, selectionRequests, registryPage, productionPage, registryActions] = await Promise.all([
    readFile(new URL("../lib/gameRegistry.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/game-registry/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../lib/worker-auth.ts", import.meta.url), "utf8"),
    readFile(new URL("../scripts/selection-worker.mjs", import.meta.url), "utf8"),
    readFile(new URL("../app/api/projects/[id]/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/projects/[id]/ProjectWorkspace.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/api/selection-requests/update/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/selection-requests/claim/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/selection-requests/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/game-registry/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/production/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/game-registry/GameRegistryActions.tsx", import.meta.url), "utf8"),
  ]);
  assert.match(registry, /args\.agentId\.trim\(\)\.toLowerCase\(\) !== "codex"/);
  assert.match(registry, /WAITING_FOR_HUMAN: \["READY_FOR_PACKAGING", "ABANDONED"\]/);
  assert.match(registry, /人工批准前资料不完整/);
  assert.match(registry, /进入人工检查前资料不完整/);
  assert.match(registry, /制作 Agent 不能更换已登记的游戏仓库/);
  assert.match(registry, /status = 'ABANDONED'/);
  assert.match(registry, /GAME_REGISTRY_TOKENS_JSON/);
  assert.match(registry, /args\.status === "CLAIMED"/);
  assert.match(registry, /publishingTransitions/);
  assert.doesNotMatch(registry, /IN_PRODUCTION: \["IN_PRODUCTION"\]/);
  assert.match(registry, /validatePublicUrl/);
  assert.match(registry, /WHERE candidate_id = \? AND status = \?/g);
  assert.match(registry, /normalizeGameRepository/);
  assert.match(registry, /validateDeliveryLinks/);
  assert.match(registry, /GitHub Pages 地址/);
  assert.match(registry, /项目状态刚刚被其他操作更新/);
  assert.match(registry, /曾被候选 .* 放弃，请重新使用原候选认领/);
  assert.match(registry, /已经创建过游戏仓库，放弃后不能复用同一候选重开/);
  assert.match(registry, /ensureRegistryColumn/);
  assert.match(registry, /h5\.protocol !== "https:"/);
  assert.match(registry, /audit\.protocol !== "https:"/);
  assert.match(registry, /claimedCandidate\?\.references/);
  assert.match(registry, /return `ref:\$\{reference\}`/);
  assert.match(registry, /if \(args\.decision === "ABANDON"\)/);
  assert.match(registry, /上架流程只支持新批量 Codex 生产记录/);
  assert.match(registry, /assertPublishedRepositoryEvidence/);
  assert.match(registry, /REQUIRED_PUBLISHED_FILES/);
  assert.match(registry, /git\/trees\/main\?recursive=1/);
  assert.match(registry, /游戏仓库 main 缺少发布完成证据/);
  assert.match(registry, /raw\.githubusercontent\.com/);
  assert.match(registry, /external_delivery_allowed !== true/);
  assert.match(registry, /training_allowed !== true/);
  assert.match(registry, /production_system_commit/);
  assert.match(registry, /delivery_commit/);
  assert.match(registry, /assertOnlyReleaseEvidenceChanged/);
  assert.match(registry, /人工验收后禁止修改游戏代码、素材或配置/);
  assert.match(registry, /assertDeliveryCommitIsCurrent/);
  assert.match(registry, /delivery_commit/);
  assert.match(registry, /compare\/\$\{commit\}\.\.\.main/);
  assert.match(registry, /PUBLISHED: \[\]/);
  assert.match(registry, /metadata\.candidate_id !== candidateId/);
  assert.match(registry, /state\.status !== "published"/);
  assert.match(registry, /state\.publication_status !== releaseStatus/);
  assert.match(registry, /missingScores/);
  assert.match(registry, /calculatedAverage/);
  assert.match(registry, /H5 地址无法访问/);
  assert.match(registry, /项目正在等待人工检查/);
  assert.match(route, /isRegistryTokenValid\(request, deviceId\)/);
  assert.match(route, /device_id/);
  assert.match(route, /action === "human-review"/);
  assert.match(route, /action === "publishing-update"/);
  assert.match(route, /上架状态只能是 IN_PRODUCTION、RELEASE_SUBMITTED 或 PUBLISHED/);
  assert.match(workerAuth, /X-Selection-Worker-Token/);
  assert.match(worker, /X-Selection-Worker-Token/);
  assert.match(projectRoute, /历史制作档案只读/);
  assert.match(projectWorkspace, /HISTORICAL PROMPT/);
  assert.match(selectionUpdate, /status = 'processing'/);
  assert.match(selectionClaim, /isSelectionWorkerTokenValid/);
  assert.match(selectionClaim, /-6 hours/);
  assert.match(registry, /Muse 反馈平台问题，等待 Codex 修复/);
  assert.doesNotMatch(registryPage, /requireChatGPTUser\("\/game-registry"\)/);
  assert.doesNotMatch(productionPage, /requireChatGPTUser\("\/production"\)/);
  assert.match(registryActions, /action: "APPROVE" \| "RETURN"/);
  assert.match(registryPage, /const canReview = Boolean\(user && isSelectionOperator\(user\.email\)\)/);
  assert.match(registryPage, /canReview && game\.status === "WAITING_FOR_HUMAN"/);
  assert.match(productionPage, /const unclaimed = games\.filter\(\(game\) => !game\.status \|\| game\.status === "ABANDONED"\)/);
  assert.match(route, /isSelectionOperator\(user\.email\)/);
  assert.match(workerAuth, /configured\.length > 0/);
  assert.match(selectionRequests, /没有查看选品任务的权限/);
});
