import React from 'react';
import { SchoolProvider, useSchool } from '@/context/SchoolContext';
import { hasRole } from '@/services/authService';
import { ParentPortal } from '@/portals/parent/ParentPortal';
import { TeacherPortal } from '@/portals/teacher/TeacherPortal';
import { CoordinatorPortal } from '@/portals/coordinator/CoordinatorPortal';
import { PrincipalPortal } from '@/portals/principal/PrincipalPortal';

export const PortalRouter: React.FC = () => {
  const { actor, coordinatorSubView } = useSchool();

  if (hasRole(actor, 'principal')) {
    return <PrincipalPortal />;
  }
  if (hasRole(actor, 'coordinator')) {
    if (coordinatorSubView === 'teacher' && hasRole(actor, 'teacher')) {
      return <TeacherPortal />;
    }
    return <CoordinatorPortal />;
  }
  if (hasRole(actor, 'teacher') || hasRole(actor, 'class_in_charge')) {
    return <TeacherPortal />;
  }
  return <ParentPortal />;
};

export function App() {
  return (
    <SchoolProvider>
      <PortalRouter />
    </SchoolProvider>
  );
}

export default App;
