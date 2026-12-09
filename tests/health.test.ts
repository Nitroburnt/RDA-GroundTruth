import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { projectHealth, weightedProgress } from '../src/services/health';
const base = { completed:false, hasPlan:true, items:[], pendingReviewHours:[], businessDate:'2026-12-09' };
describe('verified progress and project health', () => {
 it('weights milestones and treats empty milestones as zero', () => assert.equal(weightedProgress([{weight:2,tasks:[100,50]},{weight:1,tasks:[]}]),50));
 it('prioritizes formal completion and missing plans', () => { assert.equal(projectHealth({...base,completed:true}).status,'COMPLETED'); assert.equal(projectHealth({...base,hasPlan:false}).status,'UNKNOWN'); });
 it('marks overdue work red and due soon amber', () => { assert.equal(projectHealth({...base,items:[{title:'Visit',dueOn:'2026-12-08',progress:0,blocker:null}]}).status,'RED'); assert.equal(projectHealth({...base,items:[{title:'Visit',dueOn:'2026-12-16',progress:0,blocker:null}]}).status,'AMBER'); });
 it('uses a strict 48-hour review threshold', () => { assert.equal(projectHealth({...base,pendingReviewHours:[48]}).status,'GREEN'); assert.equal(projectHealth({...base,pendingReviewHours:[49]}).status,'AMBER'); });
});
