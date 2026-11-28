import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import App from '@/App';

describe('AL Matriculation UI Portals', () => {
  it('renders Parent Portal first, supports child switching, and navigates across all 5 role portals', () => {
    window.localStorage.clear();
    render(<App />);

    // 1. Parent Portal
    expect(screen.getAllByText(/AL Matriculation/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/Good Morning, Sarah!/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Aarav Ali/i).length).toBeGreaterThan(0);

    // Switch child from Aarav Ali to Meera Ali inline (1-tap in-place switch)
    fireEvent.click(screen.getByText('Meera Ali'));
    expect(screen.getAllByText(/II - B/i).length).toBeGreaterThan(0);

    // 2. Switch to Teacher Portal
    fireEvent.click(screen.getByLabelText('Switch Role Portal'));
    fireEvent.click(screen.getByText('Teacher Portal'));
    expect(screen.getByText(/Good Morning, Mr\. Karthik!/i)).toBeInTheDocument();

    // 3. Switch to Class In-Charge Portal (additive)
    fireEvent.click(screen.getByLabelText('Switch Role Portal'));
    fireEvent.click(screen.getByText('Teacher + Class In-Charge'));
    expect(screen.getByText(/Class In-Charge Duties/i)).toBeInTheDocument();

    // 4. Switch to Coordinator Portal and test Coordinator <-> Teacher role toggle
    fireEvent.click(screen.getByLabelText('Switch Role Portal'));
    fireEvent.click(screen.getByText('Coordinator + Teacher'));
    expect(screen.getByText(/Hello, Mr\. Aravind!/i)).toBeInTheDocument();

    fireEvent.click(screen.getAllByText('My Teacher Portal')[0]);
    expect(screen.getByText(/Good Morning, Mr\. Aravind!/i)).toBeInTheDocument();

    // 5. Switch to Principal Portal
    fireEvent.click(screen.getByLabelText('Switch Role Portal'));
    fireEvent.click(screen.getByText('Principal Portal'));
    expect(screen.getByText(/Good Morning, Principal Sir/i)).toBeInTheDocument();
  });
});
