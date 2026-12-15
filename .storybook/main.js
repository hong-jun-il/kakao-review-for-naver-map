// 확장의 화면(노란 막대, 옆 패널)을 경우별로 그려 보는 Storybook 설정. 배포되는 zip에는 들어가지 않는다.
/** @type {import("@storybook/html-vite").StorybookConfig} */
export default {
  framework: "@storybook/html-vite",
  stories: ["../stories/*.stories.js"],
};
