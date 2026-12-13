"""Regression checks for token preservation and generated documentation ownership."""
import hashlib, importlib.util, json, pathlib, unittest

spec=importlib.util.spec_from_file_location('release_validator',pathlib.Path(__file__).with_name('validate-release.py'))
validator=importlib.util.module_from_spec(spec);spec.loader.exec_module(validator)

class TokenExtensionTests(unittest.TestCase):
    def setUp(self):
        self.approved=json.loads((validator.R/'reference/tokens-v2.1-approved.json').read_bytes())
        source=(validator.R/'design/tokens.json').read_bytes()
        self.current=json.loads(source)
        self.digest=hashlib.sha256(source).hexdigest()
        self.record=json.loads((validator.R/'execution/frontend-token-extension-record.json').read_bytes())
    def result(self,rebind=False):
        if rebind:
            source=(json.dumps(self.current,ensure_ascii=False,indent=2)+'\n').encode()
            self.digest=self.record['currentSource']['sha256']=hashlib.sha256(source).hexdigest()
        return validator.token_extension_integrity(self.approved,self.current,self.record,self.digest)
    def test_existing_frontend_delta_is_accepted(self):
        self.assertEqual(self.result(),(True,True))
        self.assertEqual(len(self.record['addedLeafPaths']),30)
        self.assertEqual(self.record['changedLeaves'],[{'path':'layout.sidebarCompact','from':72,'to':64}])
    def test_changed_approved_color_fails_even_with_a_current_digest(self):
        self.current['colors']['accent']='#FFFFFF';self.assertFalse(self.result(rebind=True)[0])
    def test_removed_approved_leaf_fails(self):
        del self.current['radius']['control'];self.assertFalse(self.result()[0])
    def test_only_observed_sidebar_widths_are_allowed(self):
        for before,after in [(72,65),(71,64),(72,72)]:
            with self.subTest(before=before,after=after):
                self.approved['layout']['sidebarCompact']=before
                self.current['layout']['sidebarCompact']=after
                self.record['changedLeaves']=[{'path':'layout.sidebarCompact','from':before,'to':after}]
                self.assertEqual(self.result(rebind=True),(False,False))
    def test_another_change_cannot_be_authorized_by_the_record(self):
        self.current['radius']['control']=9
        self.record['changedLeaves'].append({'path':'radius.control','from':8,'to':9})
        self.assertEqual(self.result(rebind=True),(False,False))
    def test_missing_or_forged_exception_fails_even_with_unchanged_source(self):
        for declaration in [[],[{'path':'layout.headerDesktop','from':72,'to':64}]]:
            self.record['changedLeaves']=declaration
            self.assertFalse(self.result()[1])
    def test_modified_extension_cannot_be_rebound_with_a_new_digest(self):
        self.current['radius']['bubble']=21
        self.assertFalse(self.result(rebind=True)[1])
    def test_swapped_extension_cannot_be_rebound_with_the_same_count(self):
        self.current['radius']['extra']=self.current['radius'].pop('bubble')
        declared=self.record['addedLeafPaths']
        declared[declared.index('radius.bubble')]='radius.extra'
        self.assertFalse(self.result(rebind=True)[1])
    def test_undeclared_addition_fails(self):
        self.current['radius']['extra']=30;self.assertFalse(self.result()[1])
    def test_duplicate_declaration_fails(self):
        self.record['addedLeafPaths'].append('radius.bubble');self.assertFalse(self.result()[1])
    def test_stale_digest_fails(self):
        self.record['currentSource']['sha256']='stale';self.assertFalse(self.result()[1])
    def test_palette_addition_is_not_an_allowed_extension(self):
        self.current['colors']['new']='#FFFFFF';self.record['addedLeafPaths'].append('colors.new')
        self.assertEqual(self.result(),(False,False))

class DocumentNavigationTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        spec=importlib.util.spec_from_file_location('release_sync',pathlib.Path(__file__).with_name('sync-release.py'))
        cls.sync=importlib.util.module_from_spec(spec);spec.loader.exec_module(cls.sync)
        cls.outputs=cls.sync.outputs()
    def test_index_selects_the_frontend_plan_and_effective_progress(self):
        index=self.outputs['DOCUMENT_INDEX.md']
        for path in ['execution/frontend-plan.json','execution/frontend-progress.json','execution/FRONTEND_PROGRESS.md']:
            self.assertIn(']('+path+')',index)
        self.assertIn('84 task/420 bước gốc chỉ đọc',index)
    def test_compiled_backlog_file_references_resolve_from_the_kit_root(self):
        section=self.outputs['ARCHITECTURE_BLUEPRINT.md'].split('<!-- SOURCE: docs/14_IMPLEMENTATION_BACKLOG.md -->',1)[1].split('<!-- SOURCE:',1)[0]
        for path in ['execution/plan.json','execution/progress.json','execution/tasks/T001.md','IMPLEMENTATION_PLAN.md']:
            self.assertIn('`'+path+'`',section)
            self.assertTrue((self.sync.R/path).is_file())
            self.assertNotIn('`../'+path+'`',section)

if __name__=='__main__':unittest.main()
