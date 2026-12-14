import { Component, inject } from '@angular/core';
import { I18nService } from '../../../core/services/i18n.service';
@Component({selector: 'app-langue-selector', standalone: true, templateUrl: './langue-selector.component.html', styleUrl: './langue-selector.component.scss'})
export class LangueSelectorComponent {
  readonly i = inject(I18nService);
  change(event: Event): void { const value = (event.target as HTMLSelectElement).value; if (value === 'ar' || value === 'en' || value === 'fr') this.i.langue.set(value); }
}
