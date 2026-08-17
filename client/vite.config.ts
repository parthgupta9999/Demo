import { vitePlugin as remix } from "@remix-run/dev";
import { defineConfig } from "vite";
import { installGlobals } from "@remix-run/node"
import tsconfigPaths from "vite-tsconfig-paths";
import commonjs from "@rollup/plugin-commonjs";
const isStorybook = process.argv[1]?.includes("storybook");

installGlobals();


export default defineConfig({
optimizeDeps: {
  include: ["@tapis/tapisui-common","cookie","express","universal-cookie", "react-image-crop"],
},
ssr: {
  noExternal: ["@tapis/tapisui-common","@tapis/tapisui-hooks","@tapis/tapisui-api","react-dropzone"],
},
  server: {
    host: "0.0.0.0"
  },
  plugins: [!isStorybook &&
    remix({
      future: {
        v3_fetcherPersist: true,
        v3_relativeSplatPath: true,
        v3_throwAbortReason: true,
      },
    }),
  tsconfigPaths(),
  ],
});
