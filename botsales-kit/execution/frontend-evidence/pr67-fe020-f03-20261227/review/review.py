"""Read-only evidence review for FE001.S04, anchored to b6ec1e12. Run in ready-src."""
from pathlib import Path
from collections import Counter
import json, hashlib, os, subprocess, sys
sys.stdout.reconfigure(encoding='utf-8',newline='\n')
if not __debug__:
    raise RuntimeError('Assertions required. Run without -O.')
r=Path.cwd()
k=r/'botsales-kit'
sf=f=r/'BotSalesAI_Frontend'
ex=k/'execution'
fo=r.parent.parent/'merge-pr68-df5ff74b/validation/fe020-focus'
spec=target=f/'tests/fe020.spec.ts'
src17=p17=f/'evidence/frontend-ui-improvements/ui-governance-rollout-20261007/S17-current-evidence.json'
def rel(p): return p.relative_to(r).as_posix()
def read(p): return json.loads(p.read_text('utf-8-sig'))
def digest(bs): return hashlib.sha256(bs).hexdigest()
def sha(p): return digest(p.read_bytes())
def git(*args):
    return subprocess.check_output(['git','--no-optional-locks',*args],cwd=r)
def refsha(commit,p):
    return digest(git('show',commit+':'+rel(p)))
def source(s):
    return (r if s.startswith('botsales-kit/') else f)/s
def snapshot(entries):
    return digest('\n'.join(sorted(row['path']+':'+row['sha256'] for row in entries)).encode())
def checked_receipt(link):
    p=k/link['path']
    assert sha(p)==link['sha256']
    rec=read(p)
    assert sha(k/rec['logFile'])==rec['logSha256']
    return rec
def clean():
    assert not git('status','--porcelain','--untracked-files=all')
    assert not git('diff','--cached','--name-only')
    assert git('rev-parse','HEAD').decode().strip()==head
head,tree,parent=git('log','-1','--format=%H %T %P').decode().strip().split()
lpath=rel
assert head=='b6ec1e12095991eb15443f00d130341850f840bf'
assert tree=='3ab2e62c9c5a79cb7e97053c21b5aa4a5791c933'
assert parent=='96c4e5090441e625de232c33e5c5899b7e12a6c2'
clean()
ledger=read(ex/'frontend-progress.json')
plan=read(ex/'frontend-plan.json')
fst,snd=plan['tasks'][:2]
task=next(x for x in fst['implementationSteps'] if x['id']=='S04')
assert [fst['id'],snd['id']]==['FE001','FE002'] and fst['dependsOn']==[] and snd['dependsOn']==['FE001']
assert len(plan['tasks'])==28 and sum(len(t['implementationSteps']) for t in plan['tasks'])==140
for t in (fst,snd):
    assert not t['operationIds'] and not t['routeIds'] and ledger['tasks'][t['id']]['owner']=='Codex'
    assert len(t['acceptanceCases'])==3 and 'V0' in t['verificationLevel'] and 'V4' in t['verificationLevel']
assert fst['writeScope']==['docs/PROJECT_CONTEXT.md','docs/FRONTEND_SCOPE.md','docs/KNOWN_GAPS.md','../botsales-kit/execution/SESSION_HANDOFF.md']
assert snd['writeScope']==['package.json','apps/web/package.json','package-lock.json','.node-version','scripts/setup.mjs','scripts/doctor.mjs','docs/PROJECT_CONTEXT.md']
for key in fst['writeScope']+snd['writeScope']:
    p=(f/key).resolve()
    assert p.is_file() and sha(p)==refsha(head,p)
guide=(ex/'FRONTEND_PLAN_GUIDE.md').read_text('utf-8-sig')
handoff=(ex/'SESSION_HANDOFF.md').read_text('utf-8-sig')
assert 'Definition of Ready' in guide and 'Change Budget' in guide and 'FE002 Change Budget' in handoff
assert all(path in handoff for path in snd['writeScope'])
def registered(q):
    a,b=q.split('.')
    return ledger['tasks'][a]['steps'][b]['evidence']
pin=registered('FE001.S04')
assert pin['path']=='execution/frontend-evidence/pr67-c05-20261227/FE001.S04.json'
receipt=checked_receipt(pin)
assert receipt['kind']==task['requiredEvidenceKind']=='artifact_review'
assert receipt['expected']==task['verification'] and receipt['verificationScope']==plan['scope']=='FRONTEND_WITH_SYNTHETIC_MOCK_API'
assert len(receipt['sourceFiles'])==17 and snapshot(receipt['sourceFiles'])==receipt['sourceSnapshotSha256']
assert sha(k/receipt['verificationManifest']['path'])==receipt['verificationManifest']['sha256']
old_source={s['path']:s['sha256'] for s in receipt['sourceFiles']}
new_source=[dict(path=key,sha256=sha(source(key))) for key in old_source]
assert all(s['sha256']==refsha(head,source(s['path'])) for s in new_source)
foreign=[s['path'] for s in new_source if s['sha256']!=old_source[s['path']]]
assert foreign==[p17.relative_to(f).as_posix()]
n=0
entry=receipt
while 'previousEvidence' in entry:
    n+=1
    assert n<100
    entry=checked_receipt(entry['previousEvidence'])
    assert entry['taskId']=='FE001' and entry['stepId']=='S04'
related=[]
for a,t in ledger['tasks'].items():
    for b,s in t['steps'].items():
        rec=read(k/s['evidence']['path'])
        if any(source(x['path'])==target for x in rec['sourceFiles']):
            checked_receipt(s['evidence'])
            assert [source(x['path']) for x in rec['sourceFiles'] if sha(source(x['path']))!=x['sha256']]==[target]
            related.append(a+'.'+b)
assert related==['FE014.S03','FE020.S02','FE020.S03','FE020.S04','FE020.S05']
assert len(old_source)==17 and n==11
assert receipt['taskId']=='FE001' and receipt['stepId']=='S04'
assert receipt['result']=='PASS' and task['required']
assert old_source[foreign[0]]==refsha(parent,p17)
scoped=[(f/key).resolve() for key in fst['writeScope']+snd['writeScope']]
assert len(scoped)==11 and len(set(scoped))==10
assert set(fst['writeScope']).intersection(snd['writeScope'])=={'docs/PROJECT_CONTEXT.md'}
assert set(snd['writeScope']).issubset(old_source)
for t in (fst,snd):
    assert [c.split(' ')[0] for c in t['acceptanceCases']]==[t['id']+'.AC0'+str(i) for i in range(1,4)]
    assert 'API synthetic' in t['verificationLevel']
assert 'lockfile' in guide and 'npm ci' in handoff and 'FE002 không có route/operation' in handoff
for p in (f/'AI_RULES.md', ex/'SESSION_HANDOFF.md',ex/'frontend-progress.json'):
    assert sha(p)==refsha(head,p)
rules=(f/'AI_RULES.md').read_text('utf-8-sig').splitlines()
assert all('V'+str(i) in rules[147+i] for i in range(5))
assert 'API mock tổng hợp' in (f/'docs/FRONTEND_SCOPE.md').read_text('utf-8-sig')
assert 'API synthetic MSW' in (f/'docs/PROJECT_CONTEXT.md').read_text('utf-8-sig')
assert 'Missing live credentials' in (f/'docs/KNOWN_GAPS.md').read_text('utf-8-sig')
manifest=read(f/'package.json')
assert manifest['engines']=={'node':'>=24 <25','npm':'>=10'}
assert (f/'.node-version').read_text().strip()=='24.19.0'
assert all(manifest['scripts'][key]=='node scripts/'+key+'.mjs' for key in ['setup','doctor'])
web=read(f/'apps/web/package.json')
lock=read(f/'package-lock.json')
assert lock['lockfileVersion']==3
for key in ['dependencies','devDependencies']:
    assert lock['packages']['apps/web'][key]==web[key]
setup=(f/'scripts/setup.mjs').read_text('utf-8-sig')
doctor=(f/'scripts/doctor.mjs').read_text('utf-8-sig')
assert all(m in setup for m in ['Node.js 24','msw/package.json',"if(!fs.existsSync(path.join(root,'.env.local')))"])
assert all(m in doctor for m in ['Node.js 24','MSW browser worker','apps/web/public/mockServiceWorker.js'])
orig=json.loads(git('show',parent+':'+rel(p17)))
s17=read(p17)
import shlex
commit='96c4e5090441e625de232c33e5c5899b7e12a6c2'
base='df5ff74bc1cd3cac13bc03b690e6aa9371616922'
assert git('rev-parse',commit+'^').decode().strip()==base
assert git('diff','--name-only',base,commit).decode().splitlines()==[lpath(spec)]
assert sha(src17)=='f8b5a56f55c9b888250aafbd5b9dc71e70f3a4a97bd9b4f3c43712fee53c78ab'
assert [len(orig[t]) for t in ('checks','coverage','sourceFingerprints','knownLimits')]==[296,182,463,73]
assert s17['status']==orig['status']=='IN_PROGRESS'
assert set(s17)==set(orig) and {t for t in orig if orig[t]!=s17[t]}=={'recordedAt','checks','sourceFingerprints'}
assert s17['checks'][:-1]==orig['checks'] and len({c['id'] for c in s17['checks']})==297
assert s17['recordedAt']>orig['recordedAt']
assert set(s17['sourceFingerprints'])==set(orig['sourceFingerprints'])
assert [x for x in s17['sourceFingerprints'] if orig['sourceFingerprints'][x]!=s17['sourceFingerprints'][x]]==[lpath(spec)]
ch=s17['checks'][-1]
assert ch['id']=='fe020-f03-repeated-20261227'
log=r/ch['log']['path']
assert log==src17.parent/(ch['id']+'.log')
assert sha(spec)==s17['sourceFingerprints'][lpath(spec)]==hashlib.sha256(git('show',commit+':'+lpath(spec))).hexdigest()=='1a546b5a128e41f68a05e5ab39594faf18b09bcc7bf5349196bc9eca50910b61'
assert orig['sourceFingerprints'][lpath(spec)]==hashlib.sha256(git('show',base+':'+lpath(spec))).hexdigest()
sm=read(fo/'final-summary.json'); ii=read(fo/'final-integrity.json'); rc=read(fo/'focused-final.receipt.json'); js=read(fo/'focused-final.json')
assert ii['controlCommit']==sm['baselineCommit']==base and ii['readyHead']==sm['parentCommittedFinalHead']==commit
assert ii['readyTestSHA256']==sm['finalTestSHA256']==sha(spec)
assert ii['focusOriginalSHA256']==sm['originalTestSHA256']==orig['sourceFingerprints'][lpath(spec)]
ss=sm['commands']['focused-final']
assert ss['receiptSHA256']==sha(fo/'focused-final.receipt.json')
assert ss['resultJSONSHA256']==sha(fo/'focused-final.json') and ss['stats']==js['stats']
assert rc['exitCode']==ss['exitCode']==ch['exitCode']==0 and ch['result']=='PASS'
assert Path(rc['cwd'])==sf and shlex.split(ch['command'])==rc['command']
assert js['config']['argv'][2:]==rc['command'][2:] and Path(js['config']['argv'][1])==sf/rc['command'][1]
assert Path(rc['environment']['PLAYWRIGHT_JSON_OUTPUT_NAME'])==fo/'focused-final.json'
assert rc['environment']['BOTSALES_E2E_RUNTIME']=='dev' and rc['environment']['VITE_E2E_MOCK_CONTROL']=='1'
for typ in ['stdout','stderr']:
 path=fo/('focused-final.'+typ+'.log')
 assert Path(rc[typ])==path and sha(path)==rc[typ+'SHA256']==ss[typ+'SHA256']
assert sha(log)==ch['log']['sha256']==rc['stdoutSHA256'] and log.read_bytes()==Path(rc['stdout']).read_bytes()
assert all(p in ch['observed'] for p in [sha(spec),sha(fo/'focused-final.json'),base[:8],commit[:8],sf.as_posix()])
assert [js['stats'][x] for x in ['expected','unexpected','flaky','skipped']]==[6,0,0,0] and not js['errors']
assert js['config']['metadata']['actualWorkers']==1
assert len(js['suites'])==1 and len(js['suites'][0]['specs'])==6
runs=Counter()
for s in js['suites'][0]['specs']:
 assert s['ok'] and s['file']=='fe020.spec.ts' and s['line']==356 and s['title']=='FE020.F03 operations exception filter groups overdue, blocked, and unclaimed synthetic work'
 assert len(s['tests'])==1
 t=s['tests'][0]; runs[t['projectName']]+=1
 assert t['status']=='expected' and t['expectedStatus']=='passed' and len(t['results'])==1
 testresult=t['results'][0]
 assert testresult['status']=='passed' and testresult['retry']==0 and not testresult['errors']
assert runs=={'chromium':3,'firefox':3}
assert '6 passed' in log.read_text('utf-8-sig')
assert commit==parent
assert [rel(p17),rel(log)]==git('diff','--name-only',parent,head).decode().splitlines()
assert refsha(head,p17)==sha(p17) and refsha(head,log)==sha(log)
assert all(sha(r/x)==y for x,y in s17['sourceFingerprints'].items())
assert all(sha(r/c['log']['path'])==c['log']['sha256'] for c in s17['checks'])
assert refsha(head,spec)==sha(spec)
git('diff','--check',base,head)
specbody=spec.read_text('utf-8-sig').splitlines()
assert s['title'] in specbody[355]
assert "startDemoServer({ runtime: 'dev' })" in specbody[9]
body='\n'.join(specbody[355:385])
assert body.count('await filter.click()')==2
assert body.count("toHaveAccessibleName('Chỉ xem ngoại lệ (3)')")==2
assert body.count("toHaveAccessibleName('Hiện mọi công việc (4)')")==1
assert body.count("toHaveAttribute('aria-pressed', 'false')")==2
assert body.count("toHaveAttribute('aria-pressed', 'true')")==1
assert body.count("getByRole('row')).toHaveCount(5)")==2
assert body.count("getByRole('row')).toHaveCount(4)")==1
assert all(m in body for m in ['Chưa có người nhận','DEMO-SHIPMENT-LATE','DEMO-BANK-MISMATCH','DEMO-ORDER-UNCLAIMED','DH-DEMO-PAID-01','toHaveCount(0)','expect(writes).toEqual([])'])
clean()
print(f"""FE001.S04 | Rà soát độc lập nguồn và bằng chứng FE020.F03

Thư mục chạy  {r.as_posix()}
Lệnh  python -B ../../merge-pr68-df5ff74b/validation/fe020-fe001-review/review.py
HEAD  {head}
Tree  {tree}
Commit trước  {parent}
Phạm vi  {plan['scope']}

Kết luận
ĐẠT về nội dung FE001.S04. FE002 có mục tiêu, phụ thuộc, người phụ trách, giới hạn thay đổi và tiêu chí kiểm rõ ràng. Có thể thực hiện trên Frontend với API mô phỏng độc lập với Backend thật. Cần thay biên nhận cũ vì SHA-256 của S17 đã đổi. Lượt này không ghi tracker.

Tiêu chí gốc trong botsales-kit/execution/frontend-plan.json, dòng 109–114
{task['verification']}

1. Điều kiện bắt đầu và giới hạn thay đổi
Đối chiếu frontend-plan.json dòng 40–58, 71–76, 126–128, 139–157, 167–175 và 228–230, frontend-progress.json dòng 11 và 58, FRONTEND_PLAN_GUIDE.md dòng 27 và 33–40, SESSION_HANDOFF.md dòng 43–51. Kế hoạch có 28 nhiệm vụ, 140 bước. Codex phụ trách FE001 và FE002. FE001 tiếp nhận nguồn và xác định phạm vi. FE002 chỉ phụ thuộc FE001, tập trung vào khả năng tái lập công cụ và các gói phụ thuộc. Cả hai không chỉ định routeId hay operationId.
FE001.AC01–03 yêu cầu thống nhất phạm vi mock, đối chiếu nguồn và giữ thay đổi có sẵn. Đã kiểm bốn đường dẫn của FE001 so với Git
{', '.join(fst['writeScope'])}
FE002.AC01–03 yêu cầu cài sạch từ lockfile, xác định kết quả doctor hoặc lý do bị chặn và bảo vệ bí mật trong biến môi trường, mẫu và log. Đã kiểm bảy đường dẫn của FE002 so với Git
{', '.join(snd['writeScope'])}
Tổng cộng 11 lượt đối chiếu trên 10 tệp riêng biệt. Hai danh sách cùng có docs/PROJECT_CONTEXT.md. Chỉ một người ghi lockfile, ghi mã băm trước và sau lệnh cài đặt, chỉ chạy npm ci trên bản sao cô lập và bảo toàn thay đổi ngoài bảy đường dẫn.
Cấu hình chỉ định Node 24.19.0, engines yêu cầu Node 24 và npm từ 10. Danh sách dependencies và devDependencies của apps/web trùng với mục apps/web trong lockfile phiên bản 3. scripts/setup.mjs kiểm Node, dùng MSW và chỉ tạo .env.local khi chưa có. scripts/doctor.mjs kiểm Node và worker MSW. Đây là đối chiếu tĩnh.
Theo BotSalesAI_Frontend/AI_RULES.md dòng 148–152, V0 kiểm nguồn, quyền và thay đổi. V1 kiểm phiên bản, setup và doctor. V2 kiểm hợp đồng, phạm vi, import và MSW. V3 kiểm cài sạch, build và luồng React với API tổng hợp khi bị ảnh hưởng. V4 áp dụng theo rủi ro, gồm nguy cơ lộ bí mật qua gói, môi trường hoặc log. Đây là các mức cần chọn cho FE002, chưa xác nhận kết quả thực thi FE002.

2. Nguồn của biên nhận
Git sạch trước và sau. git diff --check df5ff74b b6ec1e12 đạt. Biên nhận đăng ký tại frontend-progress.json dòng 41
{pin['path']}
SHA-256 biên nhận trước  {pin['sha256']}
SHA-256 báo cáo trước  {receipt['logSha256']}
Đã kiểm {n} liên kết previousEvidence kèm log và đối chiếu 17 nguồn với HEAD. Có 16 nguồn giữ nguyên. Chỉ S17 đổi.
SHA-256 S17 trước  {old_source[foreign[0]]}
SHA-256 S17 mới  {sha(p17)}
SHA-256 tập 17 nguồn mới  {snapshot(new_source)}
Năm bước {', '.join(related)} ghim bản test FE020 trước. Cần tái xác minh riêng theo tiêu chí từng bước.

3. S17 và phép kiểm FE020.F03
{rel(p17)}
S17 vẫn IN_PROGRESS. So với 96c4e509, giữ nguyên 296 bản ghi, 182 mục phạm vi, 73 giới hạn và 462 mã băm nguồn khác. Chỉ cập nhật thời gian, mã băm tests/fe020.spec.ts ở dòng 5064 và thêm một bản ghi ở dòng 3561 cùng một log. Đã đối chiếu đủ 297 log và 463 mã băm nguồn.
SHA-256 test trước  {orig['sourceFingerprints'][rel(spec)]}
SHA-256 test mới  {sha(spec)}
Bản chạy cục bộ trên df5ff74b có thay đổi test về sau được commit tại 96c4e509. Báo cáo và biên nhận của focused-final ghi cùng tên ca, tham số chạy, thư mục và kết quả. Mô phỏng MSW trên máy chủ dev, một worker, ba lượt Chromium và ba lượt Firefox đều thành công. Không bỏ qua, thử lại hay thất bại. Mã thoát 0.
Lệnh  {ch['command']}
Thư mục chạy  {sf.as_posix()}
SHA-256 Playwright JSON  {sha(fo/'focused-final.json')}
SHA-256 biên nhận chạy  {sha(fo/'focused-final.receipt.json')}
SHA-256 log S17 trùng stdout từng byte  {sha(log)}
Bài kiểm tra ở tests/fe020.spec.ts dòng 356–385 đợi phần tổng hợp và bảng. Nó xác nhận tên nút và aria-pressed theo hai chiều, số dòng kể cả tiêu đề lần lượt 5, 4, 5, ba mã ngoại lệ và việc ẩn rồi hiện lại đơn đã hoàn tất. Bộ theo dõi yêu cầu của trang không ghi nhận phương thức ngoài GET trong ca này.

4. Giới hạn
Đây là rà soát nguồn và bằng chứng sẵn có. Không chạy lại ứng dụng hay test, không dựa vào npm run verify, các lượt test rộng hơn hoặc kết quả CI để cấp kết luận này. Không khẳng định đã tái hiện lỗi Firefox gốc hay xác định nguyên nhân chính xác. Không xác nhận API thật, Backend, CI sau sửa, kiểm thử thủ công, UAT, chấp thuận của chủ sở hữu hoặc quyền phát hành.
Các tệp focused-final bên ngoài repo cùng mã băm và mã thoát được liệt kê trong manifest.json của thư mục rà soát. Các lượt chạy khác thuộc biên nhận riêng.""")
