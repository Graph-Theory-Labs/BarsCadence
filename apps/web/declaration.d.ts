// declaration.d.ts
declare module '*.css' {
    const classes: { [key: string]: string };
    export = classes;
  }

  declare module '*.pcss' {
    const classes: { [key: string]: string };
    export = classes;
  }

declare module "*.svg" {
    import React from "react";
    const SVG: React.VFC<React.SVGProps<SVGSVGElement>>;
    export default SVG;
}

declare module "*.json" {
    const content: any;
    export default content;
}

declare module "*.jpg" {
    const content: any;
    export default content;
}

declare module "*.png" {
    const content: any;
    export default content;
}

declare module "*.woff2" {
    const content: any;
    export default content;
}
