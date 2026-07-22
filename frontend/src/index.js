import React from 'react';
import ReactDOM from 'react-dom/client';
import './App.css';

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

function App() {
  return (
    <div className="App">
      <h1>TimeClock Compliance System</h1>
      <p>Frontend application for time tracking and compliance management</p>
    </div>
  );
}

export default App;