import { Component, input } from '@angular/core';
@Component({selector: 'app-barre-progression', standalone: true, template: '<progress [value]="value()" [max]="max()" [attr.aria-label]="label()"></progress>', styleUrl: './barre-progression.component.scss'})
export class BarreProgressionComponent { readonly value = input.required<number>(); readonly max = input.required<number>(); readonly label = input.required<string>(); }
