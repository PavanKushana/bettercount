/**
 * setup.ts - runs before every test file.
 * - jest-dom adds readable checks like expect(button).toBeDisabled().
 * - fake-indexeddb gives the tests a pretend browser database (Node has no IndexedDB).
 */
import "@testing-library/jest-dom/vitest";
import "fake-indexeddb/auto";
