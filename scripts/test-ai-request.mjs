import test from 'node:test';
import assert from 'node:assert/strict';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { createFallbackModel, generateWithFallback } from '../server/ai-request.js';

test('the alternate model retains directory instructions and response constraints', () => {
  const client=new GoogleGenerativeAI('test-only');
  const primary=client.getGenerativeModel({model:'primary',systemInstruction:'Match only IDs in this fictional test directory.',generationConfig:{responseMimeType:'application/json',maxOutputTokens:100},safetySettings:[]});
  const alternate=createFallbackModel(client,primary,'alternate');
  assert.deepEqual(alternate.systemInstruction,primary.systemInstruction);
  assert.deepEqual(alternate.generationConfig,primary.generationConfig);
  assert.deepEqual(alternate.safetySettings,primary.safetySettings);
});

test('a model-unavailable response tries the existing alternate without retrying credentials', async () => {
  const missing={generateContent:async()=>{throw Object.assign(new Error('model unavailable'),{status:404});}};
  assert.equal(await generateWithFallback(missing,{generateContent:async()=> 'alternate'},'original'),'alternate');
});

test('provider overload uses the alternate AI model with the original prompt', async () => {
  const primary = { generateContent: async () => { throw Object.assign(new Error('busy'), { status: 503 }); } };
  const fallback = { generateContent: async prompt => ({ answer: prompt }) };
  assert.deepEqual(await generateWithFallback(primary, fallback, 'original'), { answer: 'original' });
});
test('a working primary model does not call the alternate', async () => {
  const primary = { generateContent: async () => 'primary' };
  const fallback = { generateContent: async () => { throw new Error('must not run'); } };
  assert.equal(await generateWithFallback(primary, fallback, 'prompt'), 'primary');
});
test('credential failures are not retried and both-model failures reach the directory fallback', async () => {
  const invalid = { generateContent: async () => { throw Object.assign(new Error('invalid'), { status: 403 }); } };
  const busy = { generateContent: async () => { throw Object.assign(new Error('busy'), { status: 503 }); } };
  const unexpected = { generateContent: async () => { throw new Error('must not run'); } };
  await assert.rejects(generateWithFallback(invalid, unexpected, 'prompt'), /invalid/);
  await assert.rejects(generateWithFallback(busy, busy, 'prompt'), /busy/);
});
