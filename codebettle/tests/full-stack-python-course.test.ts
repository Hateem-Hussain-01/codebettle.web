import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { partitionLiveBatches } from '../lib/live-batches';
import { FULL_STACK_PYTHON_FEE_PKR, FULL_STACK_TRACKS } from '../lib/full-stack-python-course';

const batch=(status:'upcoming'|'ongoing'|'completed')=>({id:'b',courseId:'c',batchNumber:10,status,createdAt:'',updatedAt:''});
test('live batches are published open courses with upcoming or ongoing batch',()=>{
  const courses=[{id:'a',status:'published' as const,isComingSoon:false},{id:'b',status:'published' as const,isComingSoon:true},{id:'c',status:'published' as const,isComingSoon:false}];
  const out=partitionLiveBatches(courses,{a:batch('upcoming'),b:batch('ongoing'),c:batch('completed')});
  assert.deepEqual(out.live.map(c=>c.id),['a']); assert.deepEqual(out.other.map(c=>c.id),['b','c']);
});
test('fee is 2800 and both tracks exist',()=>{assert.equal(FULL_STACK_PYTHON_FEE_PKR,2800);assert.equal(FULL_STACK_TRACKS.length,2);});
test('courses page has live filter and detail has roadmap copy',()=>{
  assert.match(readFileSync(new URL('../app/courses/courses-client.tsx',import.meta.url),'utf8'),/Live Batches/);
  assert.match(readFileSync(new URL('../components/courses/FullStackRoadmap.tsx',import.meta.url),'utf8'),/Choose one track/);
});
