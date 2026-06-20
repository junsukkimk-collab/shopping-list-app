import { chromium } from 'playwright';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FILE_URL = 'file://' + path.resolve(__dirname, 'shopping-list.html');

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage();

let passed = 0;
let failed = 0;

function assert(cond, label) {
  if (cond) {
    console.log(`  ✅ ${label}`);
    passed++;
  } else {
    console.log(`  ❌ ${label}`);
    failed++;
  }
}

await page.goto(FILE_URL);
// 테스트 시작 전 localStorage 초기화 후 재로드
await page.evaluate(() => localStorage.removeItem('shopping'));
await page.reload();

console.log('\n=== 쇼핑 리스트 자동 테스트 ===\n');

// ----- 1. 초기 상태 -----
console.log('1. 초기 상태');
const emptyMsg = await page.locator('#empty').isVisible();
assert(emptyMsg, '빈 상태 메시지 표시됨');
const itemCount = await page.locator('#list li').count();
assert(itemCount === 0, '아이템 0개');

// ----- 2. 아이템 추가 (버튼 클릭) -----
console.log('\n2. 아이템 추가');
await page.fill('#item-input', '사과');
await page.click('#add-btn');
await page.fill('#item-input', '바나나');
await page.press('#item-input', 'Enter');  // Enter 키로도 추가
await page.fill('#item-input', '우유');
await page.click('#add-btn');

const count = await page.locator('#list li').count();
assert(count === 3, '아이템 3개 추가됨');

const names = await page.locator('#list li .name').allTextContents();
assert(names[0] === '사과', '첫 번째 아이템: 사과');
assert(names[1] === '바나나', '두 번째 아이템: 바나나 (Enter 키로 추가)');
assert(names[2] === '우유', '세 번째 아이템: 우유');

const emptyHidden = !(await page.locator('#empty').isVisible());
assert(emptyHidden, '아이템 있으면 빈 상태 메시지 숨겨짐');

// ----- 3. 빈 입력 무시 -----
console.log('\n3. 빈 입력 무시');
await page.fill('#item-input', '   ');
await page.click('#add-btn');
const countAfterEmpty = await page.locator('#list li').count();
assert(countAfterEmpty === 3, '공백만 입력 시 추가 안 됨');

// ----- 4. 체크 기능 -----
console.log('\n4. 체크/언체크');
const firstCheckbox = page.locator('#list li:first-child input[type="checkbox"]');
await firstCheckbox.check();
const isChecked = await firstCheckbox.isChecked();
assert(isChecked, '첫 번째 아이템 체크됨');

const hasStrikethrough = await page.locator('#list li:first-child').evaluate(el =>
  el.classList.contains('checked')
);
assert(hasStrikethrough, '체크된 아이템에 checked 클래스 적용됨');

const summaryText = await page.locator('#summary').textContent();
assert(summaryText.trim() === '1 / 3 완료', `요약 텍스트: "${summaryText.trim()}"`);

// 언체크
await firstCheckbox.uncheck();
const isUnchecked = !(await firstCheckbox.isChecked());
assert(isUnchecked, '다시 언체크됨');
const summaryAfterUncheck = await page.locator('#summary').textContent();
assert(summaryAfterUncheck.trim() === '0 / 3 완료', '요약 0 / 3으로 복구됨');

// ----- 5. 삭제 기능 -----
console.log('\n5. 아이템 삭제');
// 두 번째 아이템(바나나) 삭제
await page.locator('#list li:nth-child(2) .delete-btn').click();
const countAfterDelete = await page.locator('#list li').count();
assert(countAfterDelete === 2, '삭제 후 아이템 2개');

const remainingNames = await page.locator('#list li .name').allTextContents();
assert(!remainingNames.includes('바나나'), '바나나 삭제됨');
assert(remainingNames.includes('사과') && remainingNames.includes('우유'), '나머지 아이템 유지됨');

// ----- 6. localStorage 유지 -----
console.log('\n6. localStorage 유지 (새로고침 후)');
// 저장 전 체크
await page.locator('#list li:first-child input[type="checkbox"]').check();
await page.reload();
const countAfterReload = await page.locator('#list li').count();
assert(countAfterReload === 2, '새로고침 후 아이템 2개 유지됨');
const checkedAfterReload = await page.locator('#list li:first-child input[type="checkbox"]').isChecked();
assert(checkedAfterReload, '새로고침 후 체크 상태 유지됨');

// ----- 7. 전체 삭제 후 빈 메시지 복귀 -----
console.log('\n7. 전체 삭제 후 빈 상태');
for (let i = 0; i < 2; i++) {
  await page.locator('#list li:first-child .delete-btn').click();
}
const emptyVisible = await page.locator('#empty').isVisible();
assert(emptyVisible, '모두 삭제 후 빈 상태 메시지 다시 표시됨');
const summaryEmpty = await page.locator('#summary').textContent();
assert(summaryEmpty.trim() === '', '아이템 없으면 요약 텍스트 없음');

// ----- 결과 -----
console.log(`\n${'='.repeat(35)}`);
console.log(`결과: ${passed} 통과 / ${failed} 실패`);
if (failed === 0) {
  console.log('모든 테스트 통과 ✅');
} else {
  console.log('일부 테스트 실패 ❌');
}

await browser.close();
process.exit(failed === 0 ? 0 : 1);