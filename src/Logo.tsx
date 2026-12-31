import './logo.css';

export default function Logo({className = ''}: {className?: string}) {
  return <a href="#/" className={`${className} structor-logo`} aria-label="Structor home">
    <img src="/structor-logo.jpg" alt="Structor" width="1280" height="853"/>
  </a>;
}
