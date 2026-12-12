'use client';
import { useState, useEffect } from 'react';

// Using placeholder colors for demonstration as we don't have images
const colors = ['bg-primary', 'bg-secondary', 'bg-error'];

export default function Slider() {
  const [currentIndex, setCurrentIndex] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % colors.length);
    }, 3000);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="relative w-full h-64 overflow-hidden rounded shadow-md">
      {colors.map((color, index) => (
        <div
          key={index}
          className={`absolute inset-0 transition-opacity duration-1000 ${index === currentIndex ? 'opacity-100' : 'opacity-0'} ${color}`}
        >
          <div className="flex items-center justify-center h-full text-white font-bold text-2xl">
            Slide {index + 1}
          </div>
        </div>
      ))}
    </div>
  );
}
