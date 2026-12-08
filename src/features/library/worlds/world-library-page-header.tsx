import { Button } from 'skytrack-ui/button'
import { PageHeader } from 'skytrack-ui/page-header'

export function WorldLibraryPageHeader ({
  onReconstruct,
  onImport
}: {
  onReconstruct: () => void
  onImport: () => void
}) {
  return (
    <PageHeader
      className='sticky top-0 z-20 ms-lib-page-header flex flex-col gap-2 px-6 pb-4 pt-5'
      title='Worlds'
      toolbar={
        <div className='flex gap-2'>
          <Button variant='outline' onClick={onReconstruct}>
            Reconstruct world
          </Button>
          <Button onClick={onImport}>Import world</Button>
        </div>
      }
    />
  )
}
