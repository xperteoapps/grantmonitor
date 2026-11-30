import { redirect } from 'next/navigation';

// /app → panel źródeł (pierwszy ekran po zalogowaniu)
export default function Page() {
  redirect('/app/admin/zrodla');
}
