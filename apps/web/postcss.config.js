module.exports = {
  plugins: [
    require("postcss-import"),
    require("postcss-simple-vars"),
    require("postcss-preset-env")(),
    require("postcss-nested")({
      preserveEmpty: true
    }),
  ],
};
