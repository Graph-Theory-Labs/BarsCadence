/** Mirrors packages/music-framework; tests compile as CommonJS since the app's tsconfig targets ESNext modules for webpack. */
module.exports = {
    roots: ["<rootDir>/src"],
    testMatch: ["**/__tests__/**/*.test.+(ts|tsx)"],
    transform: {
        "^.+\\.(ts|tsx)$": ["ts-jest", { tsconfig: { module: "commonjs" } }],
    },
};
