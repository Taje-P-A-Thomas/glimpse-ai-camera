import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import Anthropic, { replies, requests, textReply } from '@anthropic-ai/sdk';
import { MODEL, analyse, askAbout, friendlyError, testKey } from '../src/lib/claude.ts';
import spec from '../src/lib/spec.json';

describe('Claude calls from the app', () => {
  afterEach(() => {
    requests.length = 0;
    replies.length = 0;
  });

  it('sends the photo with the mode prompt and JSON schema, and parses the answer', async () => {
    replies.push(textReply(JSON.stringify({ common_name: 'Monstera' })));
    const out = await analyse('key-123', 'plant', 'AAAA', 'image/png');
    assert.deepEqual(out, { common_name: 'Monstera' });
    const { options, body } = requests[0];
    assert.equal(options.apiKey, 'key-123');
    assert.equal(body.model, MODEL);
    assert.deepEqual(body.output_config.format, { type: 'json_schema', schema: spec.schemas.plant });
    const [image, text] = body.messages[0].content;
    assert.deepEqual(image.source, { type: 'base64', media_type: 'image/png', data: 'AAAA' });
    assert.equal(text.text, spec.prompts.plant);
  });

  it('explains refusals, empty answers and cut-off JSON', async () => {
    replies.push(textReply('{}', 'refusal'));
    await assert.rejects(analyse('k', 'menu', 'A', 'image/jpeg'), { message: "Claude couldn't help with this image." });
    replies.push({ stop_reason: 'end_turn', content: [] });
    await assert.rejects(analyse('k', 'menu', 'A', 'image/jpeg'), {
      message: 'No answer came back. Please try again.',
    });
    replies.push(textReply('{"dishes": ['));
    await assert.rejects(analyse('k', 'menu', 'A', 'image/jpeg'), {
      message: 'The answer was cut off. Please try again.',
    });
  });

  it('answers follow-up questions in plain text', async () => {
    replies.push(textReply('  It needs bright, indirect light.  '));
    const a = await askAbout('k', 'plant', 'A', 'image/jpeg', 'Monstera', 'Where should it go?');
    assert.equal(a, 'It needs bright, indirect light.');
    assert.match(requests[0].body.messages[0].content[1].text, /Question: Where should it go\?/);
  });

  it('checks a key against the model', async () => {
    replies.push({});
    await testKey('k');
    assert.equal(requests[0].model, MODEL);
  });

  it('turns API errors into friendly messages', () => {
    assert.match(friendlyError(new Anthropic.AuthenticationError(401)), /API key was not accepted/);
    assert.match(friendlyError(new Anthropic.PermissionDeniedError(403)), /does not have access/);
    assert.match(friendlyError(new Anthropic.RateLimitError(429)), /Too many requests/);
    assert.match(friendlyError(new Anthropic.APIConnectionError(undefined)), /No connection/);
    assert.equal(friendlyError(new Anthropic.APIError(500)), 'Claude returned an error (500).');
    assert.equal(friendlyError(new Error('Plain')), 'Plain');
    assert.equal(friendlyError('??'), 'Something went wrong.');
  });
});
