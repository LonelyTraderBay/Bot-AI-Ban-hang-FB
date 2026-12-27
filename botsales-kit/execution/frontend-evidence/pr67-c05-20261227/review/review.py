"""Read-only review of the FE001.S04 source and C05 evidence at fa9e534d."""
from pathlib import Path
from datetime import datetime, timezone
from collections import Counter
import hashlib, json, os, subprocess, sys, zipfile, shlex
sys.stdout.reconfigure(encoding="utf-8",newline="\n")
if not __debug__: raise RuntimeError("Run without -O")
r=Path.cwd()
k=r/'botsales-kit'
f=r/'BotSalesAI_Frontend'
v=r.parent/'validation'
ex=k/'execution'
exp=v/'c05-experiment'
inc=v/'c05-integrate-8cda52e'
cs=v/'c05-integration-check'
p17=f/'evidence/frontend-ui-improvements/ui-governance-rollout-20261007/S17-current-evidence.json'
target=f/'tests/ui-master-resources.spec.ts'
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
def walk(suite):
    for spec in suite.get('specs',[]):
        for test in spec['tests']: yield spec,test
    for group in suite.get('suites',[]): yield from walk(group)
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
base=git('rev-parse','HEAD~2').decode().strip()
assert head=='fa9e534da3abcc9bcbea8047211fa6a3fa857df5' and tree=='15a88dd01dfcd294a2314145e3a90011421d88c3'
assert parent=='e307d12e8caa752db9ae7ec81ca8d742c8d76f14' and base=='8cda52e59ee649367efcc9debab6b10167dffa5a'
clean()
git('diff','--check',base,head)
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
assert pin['path']=='execution/frontend-evidence/pr67-r19-clock-20261227/FE001.S04.json'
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
assert related==['FE010.S05','FE015.S02','FE015.S04','FE015.S05']
prev=json.loads(git('show',parent+':'+rel(p17)))
curr=read(p17)
assert sha(p17)==refsha(head,p17)=='6698ed551fc5fc177b67f0511b925d35c09e93e38792d3b8cd47a57d81a3a1b0'
assert old_source[foreign[0]]==refsha(parent,p17)==refsha(base,p17)
assert set(curr)==set(prev) and {key for key in curr if curr[key]!=prev[key]}=={'checks','recordedAt','sourceFingerprints'}
assert curr['recordedAt']>prev['recordedAt'] and curr['status']=='IN_PROGRESS'
assert len(prev['checks'])==291 and curr['checks'][:291]==prev['checks']
assert len(curr['checks'])==len({x['id'] for x in curr['checks']})==296
assert len(curr['coverage'])==182 and len(curr['knownLimits'])==73
oldfp=prev['sourceFingerprints']
nowfp=curr['sourceFingerprints']
assert len(nowfp)==463 and oldfp.keys()==nowfp.keys() and [s for s in oldfp if oldfp[s]!=nowfp[s]]==[rel(target)]
assert oldfp[rel(target)]==refsha(base,target)
assert nowfp[rel(target)]==sha(target)==refsha(parent,target)==refsha(head,target)=='8ed9dbd295371b7845c177b3672360eca0303061d689325a46b4884e18b42311'
assert all(sha(r/p)==s for p,s in nowfp.items())
assert all(sha(r/x['log']['path'])==x['log']['sha256'] for x in curr['checks'])
added=curr['checks'][291:]
assert set(git('diff','--name-only',parent,head).decode().splitlines())=={rel(p17),*(s['log']['path'] for s in added)}
assert git('diff','--name-only',base,parent).decode().strip()==rel(target)
fin=read(cs/'final-summary.json')
basef=read(cs/'baseline.json')
assert len(basef)==617 and basef==read(exp/'baseline-files.json')
assert fin['commit']==base and fin['testSHA256']==sha(target)
assert [p for p,h in basef.items() if sha(cs/'src'/p)!=h]==[rel(target)] and sha(cs/'src'/rel(target))==sha(target)
export=read(exp/'export-receipt.json')
assert export['sourceCommit']==base and sha(exp/'snapshot-8cda.tar')==export['archiveSha256']
assert sha(exp/'src'/rel(target))==oldfp[rel(target)]
arc=v/'c05-ci-trace/artifact-17966486859.zip'
assert sha(arc)=='baddb98d60ccd97de821a3a53ae1d5aefdb29b741b8fd85a3baf5638d9109480'
with zipfile.ZipFile(arc) as z:
    planname=next(p for p in z.namelist() if p.endswith('.plan.json'))
    hosted=z.read(planname)
    origin=json.loads(z.read(planname.replace('.plan.json','.json')))
    fail=[t['results'][0]['error']['location'] for sp,t in walk(origin) if t['status']=='unexpected']
    assert len(fail)==1 and fail[0]['file'].endswith(target.name) and fail[0]['line']==36
    assert [origin['stats'][k] for k in ['expected','unexpected','skipped']]==[116,1,16]
ci=json.loads(hosted)
assert ci['workers']==3 and ci['project']=='firefox' and ci['shard']=='6/9' and len(set(ci['ids']))==133
groups=[(exp,'controlled-412',2,1),(inc,'c05',6,1),(cs,'four-chromium',39,2),(cs,'four-firefox',39,2),(cs,'shard-firefox-6',133,3),(exp,'original',10,1)]
notes=[]
for j,(wd,key,total,workers) in enumerate(groups):
    path=wd/(key+'.receipt.json')
    rc=read(path)
    jp=wd/(key+'.json') if j!=4 else Path(fin['commands'][key]['resultJSON'])
    assert rc['exitCode']==0 and all(sha(Path(rc[ch]))==rc[ch+'SHA256'] for ch in ['stdout','stderr'])
    assert Path(rc['cwd'])==(f if j==1 else wd/'src/BotSalesAI_Frontend')
    data=read(jp)
    rows=list(walk(data))
    assert len(rows)==data['stats']['expected']==total and all(data['stats'][q]==0 for q in ['skipped','flaky','unexpected'])
    assert not data['errors'] and data['config']['workers']==workers
    assert all(sp['ok'] and t['expectedStatus']=='passed' and t['status']=='expected' and len(t['results'])==1 and t['results'][0]['status']=='passed' and t['results'][0]['retry']==0 for sp,t in rows)
    projects=Counter(t['projectName'] for sp,t in rows)
    assert projects==({'chromium':total//2,'firefox':total//2} if j in (0,1,5) else {'chromium' if j==2 else 'firefox':total})
    if j<5:
        s=added[j]
        assert rc['command']==shlex.split(s['command']) and s['expected']==s['observed'] and sha(jp) in s['observed']
        assert Path(rc['cwd']).as_posix() in s['observed'] and s['exitCode']==0 and s['result']=='PASS'
        assert (r/s['log']['path']).read_bytes()==Path(rc['stdout']).read_bytes()
    if wd==cs:
        run=fin['commands'][key]
        assert run['receiptSHA256']==sha(path) and run['stdoutSHA256']==rc['stdoutSHA256'] and run['jsonSHA256']==sha(jp)
    if j in [2,3]:
        assert Counter(sp['file'] for sp,t in rows)=={'fe010.spec.ts':12,'fe015.spec.ts':15,'ui-finance-management.spec.ts':5,target.name:7}
        assert rc['environment']['BOTSALES_E2E_RUNTIME']=='dev'
    if j==4:
        assert rc['environment']['BOTSALES_E2E_RUNTIME']=='preview'
        local=jp.with_suffix('.plan.json')
        assert local.read_bytes()==hosted and sha(local) in s['observed'] and set(ci['ids'])=={sp['id'] for sp,t in rows}
        assert sum(sp['file']==target.name for sp,t in rows)==7
    if j==0:
        out=Path(rc['stdout']).read_text('utf-8-sig').splitlines()
        assert out.count('WAREHOUSE_RESPONSE PATCH 412 "1"')==out.count('CONTROL second reconciliation and final save completed')==2
    if j==1:
        assert rc['testFileSHA256']==sha(target) and all(sp['file']==target.name and sp['line']==33 for sp,t in rows)
    notes.append(f"{key}   {total}/{total}   {workers} worker   exit 0   SHA-256 biên nhận {sha(path)}\n  SHA-256 stdout {rc['stdoutSHA256']}\n  SHA-256 JSON   {sha(jp)}")
clean()
print(f"""FE001.S04 — Rà soát độc lập hồ sơ sau thay đổi C05
UTC  {datetime.now(timezone.utc).isoformat()}
Người rà soát  Codex, độc lập với người sửa C05 và người lập biên nhận
Loại  artifact_review
Phạm vi  {plan['scope']}
CWD  {r.as_posix()}
HEAD  {head}
Tree  {tree}
Parent  {parent}
Lệnh  python -B ../validation/c05-fe001-review/review.py

KẾT LUẬN
ĐẠT về nội dung FE001.S04. Điều kiện bắt đầu FE002, phạm vi thay đổi, người phụ trách và cách kiểm tra đều có nguồn. Phạm vi Frontend dùng API mô phỏng, không yêu cầu Backend thật. Biên nhận đang đăng ký cần thay bằng biên nhận mới có liên kết đến lịch sử.
Kỳ vọng theo frontend-plan.json dòng 110–114
{task['verification']}

1. Điều kiện bắt đầu và giới hạn thay đổi
Đối chiếu botsales-kit/execution/frontend-plan.json dòng 40–58, 71–76, 110–114, 126–128, 139–157, 167–175 và 228–230 cùng frontend-progress.json dòng 11 và 58. FE001 tiếp nhận nguồn và xác lập phạm vi. FE002 tái lập công cụ cùng các gói phụ thuộc, chỉ phụ thuộc FE001. Codex phụ trách cả hai. Hai mục không chỉ định routeId hay operationId. Đây là thứ tự của kế hoạch, chưa xác nhận FE002 hoàn thành.
FE001.AC01–03 yêu cầu phạm vi mock nhất quán, đối chiếu đúng nguồn và bảo toàn thay đổi. Phạm vi FE001 gồm docs/PROJECT_CONTEXT.md, docs/FRONTEND_SCOPE.md, docs/KNOWN_GAPS.md trong Frontend và botsales-kit/execution/SESSION_HANDOFF.md.
FRONTEND_PLAN_GUIDE.md dòng 27 và 33–40 cùng SESSION_HANDOFF.md dòng 43–51 ghi Definition of Ready và Change Budget. FE002 có một mục tiêu, bảy tệp thuộc BotSalesAI_Frontend đã khớp HEAD.
{', '.join(snd['writeScope'])}
Chỉ một người ghi lockfile. Ghi nhận mã băm trước và sau cài đặt trong bản sao cô lập. Bảo toàn thay đổi ngoài phạm vi. FE002.AC01–03 yêu cầu cài sạch từ lockfile, chạy doctor hoặc nêu lý do bị chặn, bảo vệ bí mật trong tệp môi trường, mẫu và log.
Theo BotSalesAI_Frontend/AI_RULES.md dòng 132 và 148–152, V0 đối chiếu nguồn, quyền và Git. V1 kiểm manifest, phiên bản, setup và doctor. V2 kiểm lockfile, phạm vi ghi, import, contract và MSW. V3 kiểm cài sạch, build và luồng React với API tổng hợp khi có ảnh hưởng. V4 tập trung vào rủi ro lộ bí mật qua gói, biến môi trường và log. Đây là tiêu chí lựa chọn kiểm tra.

2. Nguồn và lịch sử
Git sạch trước và sau. git diff --check 8cda52e5 fa9e534d đạt. Biên nhận đã đăng ký tại frontend-progress.json dòng 41
{pin['path']}
SHA-256 biên nhận {pin['sha256']}
SHA-256 báo cáo trước {receipt['logSha256']}
Đã đối chiếu {n} liên kết previousEvidence và log. 16/17 nguồn giữ nguyên. Chỉ S17 thay đổi.
SHA-256 S17 trước {old_source[foreign[0]]}
SHA-256 S17 mới   {sha(p17)}
SHA-256 tập 17 nguồn mới {snapshot(new_source)}
Bốn bước {', '.join(related)} cùng ghim test C05 cũ. Cần tái xác minh riêng. Lần rà soát này không sửa tracker.

3. S17 và bằng chứng C05
Đã so {rel(p17)} với e307d12e. S17 vẫn IN_PROGRESS. Giữ nguyên 291 bản ghi trước, 182 dòng phạm vi, 73 giới hạn và 462 mã băm khác. Chỉ thêm 5 bản ghi tại dòng 3501–3560, cập nhật thời gian và mã băm của {rel(target)}. Đã đối chiếu đủ 296 log và 463 nguồn.
SHA-256 test cũ {oldfp[rel(target)]}
SHA-256 test mới {sha(target)}
Thí nghiệm trên bản sao 8cda52e5 dùng fixture riêng để giữ phản hồi phiên bản 2 rồi gửi lưu với phiên bản 1. Cả hai trình duyệt thấy HTTP 412, thực hiện hai lần đối chiếu và lưu thành công. Bản gốc đạt 10/10 tại máy này. Thí nghiệm cho thấy một cách tái hiện xung đột, chưa xác định nguyên nhân lỗi CI.
Bản tích hợp 8cda52e5 cộng thay đổi sau đó commit e307d12e đạt 6/6 tại tên tệp thật, ba lần mỗi trình duyệt. Bài này chờ cảnh báo cập nhật trên dev/MSW, không tự chứng minh nhánh 412. Trong bản sao kiểm tra bốn spec và phân đoạn, chỉ test C05 khác trong 617 tệp nguồn đã đối chiếu.
Bốn spec đạt 39/39 trên mỗi trình duyệt với MSW, mặc định dev và một ca tài chính dùng bản demo preview. Firefox 6/9 đạt 133/133. Mặc định preview, C05 và một số bài chọn dev. Kiểm tra tài nguyên phiên có khởi chạy máy chủ live cục bộ. Kế hoạch khớp từng byte với artifact GitHub 17966486859, SHA-256 {digest(hosted)}. Kết quả CI gốc vẫn là 116 đạt, 1 lỗi và 16 bỏ qua. Các lượt cục bộ dưới đây không có ca bỏ qua, bất ổn hay thử lại.
""")
print('\n'.join(notes))
print("""
4. Giới hạn
Các log C05 mới đều khớp stdout, lệnh, thư mục chạy, mã thoát và SHA-256 JSON. Biên nhận lệnh, JSON Playwright, trace, fixture 412 và bản sao thử nghiệm nằm ngoài kho. Xem manifest.json và review.py cùng thư mục với báo cáo này.
Rà soát chỉ đọc nguồn và bằng chứng có sẵn. Không chạy lại ứng dụng, doctor hoặc test. Không dùng kết quả npm run verify của fa9e534d để kết luận. Chưa xác nhận Backend, API thật, CI sau sửa, kiểm tra thủ công, UAT, chấp thuận của chủ sở hữu hay quyền phát hành.""")
