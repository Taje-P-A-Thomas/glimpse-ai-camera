// Stand-in for @anthropic-ai/sdk: records each request and returns whatever a test queues.
export const requests = [];
export const replies = [];

class APIError extends Error {
  constructor(status, message = 'API error') {
    super(message);
    this.status = status;
  }
}
class AuthenticationError extends APIError {}
class PermissionDeniedError extends APIError {}
class RateLimitError extends APIError {}
class APIConnectionError extends APIError {}

export default class Anthropic {
  static APIError = APIError;
  static AuthenticationError = AuthenticationError;
  static PermissionDeniedError = PermissionDeniedError;
  static RateLimitError = RateLimitError;
  static APIConnectionError = APIConnectionError;

  constructor(options) {
    this.options = options;
    this.beta = {
      messages: {
        create: async (body) => {
          requests.push({ options, body });
          const next = replies.shift();
          if (next instanceof Error) throw next;
          return next;
        },
      },
    };
    this.models = {
      retrieve: async (id) => {
        requests.push({ options, model: id });
        const next = replies.shift();
        if (next instanceof Error) throw next;
        return { id };
      },
    };
  }
}

/** Test helper: a reply whose only text block is `text`. */
export const textReply = (text, stop_reason = 'end_turn') => ({ stop_reason, content: [{ type: 'text', text }] });
