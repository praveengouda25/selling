import Head from "next/head";
import Navbar from "./dls/Navber/Navbar";
import { Footer } from "./Footer";
import Chat from "./Chat";

const Layout = ({ children }: any) => {
  return (
    <>
      <Head>
        <title>V9 Properties | Buy and Sell Properties in Mysuru</title>
        <meta name="description" content="Discover residential properties, plots, houses, villas, and commercial properties in Mysuru with V9 Properties." />
        <meta property="og:title" content="V9 Properties | Mysuru Real Estate" />
        <meta property="og:description" content="Your Property Journey. Our Priority." />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <link rel="icon" href="/favicon.ico" />
        <link rel="shortcut icon" href="/favicon.ico" />
      </Head>
      <Navbar />
      <main>{children}</main>
      <Footer />
      <Chat />
    </>
  );
};

export default Layout;
