import { useState } from "react";
import { MdSmartToy } from "react-icons/md";
import ChatWindow from "./ChatWindow";

export default function Chat() {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <div className="assistant-widget">
      {isOpen && <ChatWindow onClose={() => setIsOpen(false)} />}
      <button
        type="button"
        className="assistant-launcher"
        onClick={() => setIsOpen((open) => !open)}
        aria-label={isOpen ? "Close V9 Property Assistant" : "Open V9 Property Assistant"}
        aria-expanded={isOpen}
        aria-controls="v9-assistant-panel"
      >
        <span className="assistant-launcher-icon"><MdSmartToy /></span>
        <span className="assistant-launcher-label">Ask V9</span>
      </button>
    </div>
  );
}
