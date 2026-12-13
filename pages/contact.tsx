import { FormEvent, useState } from "react";
import { MdPhone, MdEmail, MdLocationOn } from "react-icons/md";

export default function Contact() {
  const [status, setStatus] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);

    setStatus("Sending...");
    const response = await fetch("/api/contact", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: data.get("name"),
        email: data.get("email"),
        phone: data.get("phone"),
        subject: data.get("subject"),
        message: data.get("message"),
        website: data.get("website"),
      }),
    }).catch(() => null);

    if (response && response.ok) {
      form.reset();
      setStatus("Your enquiry was received.");
    } else {
      setStatus("Unable to send your enquiry. Please call or email V9 Properties.");
    }
  }

  return (
    <>
      <section className="page-hero">
        <p className="eyebrow">CONTACT V9 PROPERTIES</p>
        <h1>Let&apos;s Discuss Your Property Journey</h1>
        <p>Reach our Mysuru team for buying, selling, consultation, or documentation assistance.</p>
      </section>
      <section className="content-grid">
        <div>
          <h2>V9 Properties</h2>
          <p><MdLocationOn /> No. 34, Mahalakshmi Layout, 1st Stage, Varuna, Mysore, Karnataka</p>
          <p><MdPhone /> <a href="tel:+916366915069">+91 63669 15069</a></p>
          <p><MdEmail /> <a href="mailto:v9propertiesmysuru@gmail.com">v9propertiesmysuru@gmail.com</a></p>
          <a className="button button-gold" href="https://wa.me/916366915069" target="_blank" rel="noreferrer">WhatsApp V9 Properties</a>
        </div>
        <form className="form-grid" onSubmit={submit}>
          <label className="full">Full Name<input name="name" required /></label>
          <label>Email<input name="email" type="email" required /></label>
          <label>Phone<input name="phone" type="tel" required /></label>
          <label className="full">
            Subject
            <select name="subject">
              <option>Property Enquiry</option>
              <option>Consultation Request</option>
              <option>Sell a Property</option>
              <option>General Enquiry</option>
            </select>
          </label>
          <label className="full">Message<textarea name="message" required /></label>
          <label aria-hidden="true" style={{ position: "absolute", left: "-10000px" }}>Website<input name="website" tabIndex={-1} autoComplete="off" /></label>
          <button className="button button-gold full" type="submit">Send Enquiry</button>
          {status ? <p className="full">{status}</p> : null}
        </form>
      </section>
    </>
  );
}
