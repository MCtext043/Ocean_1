import { useSearchParams } from 'react-router-dom'
import { GroupQuickPick } from './GroupQuickPick'
import { SoloQuickPick } from './SoloQuickPick'
import './quickPickPage.css'

export function QuickPickPage() {
  const [params] = useSearchParams()
  const mode = (params.get('mode') ?? 'solo') as 'solo' | 'group'
  if (mode === 'group') return <GroupQuickPick />
  return <SoloQuickPick />
}

