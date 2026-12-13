import { GetServerSideProps } from "next";
export default function Robots(){return null;}
export const getServerSideProps:GetServerSideProps=async({res})=>{
  const site=process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/,"");
  res.setHeader("Content-Type","text/plain; charset=utf-8");
  res.write(`User-agent: *\nAllow: /\nDisallow: /admin/\nDisallow: /seller/\n${site?`Sitemap: ${site}/sitemap.xml\n`:""}`);
  res.end();return{props:{}};
};
