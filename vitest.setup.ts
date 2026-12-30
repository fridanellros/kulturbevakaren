// Adds matchers such as toBeInTheDocument() to expect().
import "@testing-library/jest-dom/vitest";

// .env is loaded for DATABASE_URL (test/db-global-setup.ts), but no test may
// call the real language model: tests that need one use test/fake-model.ts.
delete process.env.ANTHROPIC_API_KEY;
