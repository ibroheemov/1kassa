export type BranchOption = {
  id: string;
  name: string;
  isMain?: boolean;
  lat?: number | null;
  lng?: number | null;
  /** Metres around the branch within which an employee may check in. */
  radius?: number;
};

/** A branch as listed on the Filiallar page. */
export type BranchRow = {
  id: string;
  name: string;
  address: string | null;
  isMain: boolean;
  lat: number | null;
  lng: number | null;
  radius: number;
  employeeCount: number;
};
