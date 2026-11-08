import {CategoryCosts} from '../components/insights/CategoryCosts';
import {ExpensiveContracts} from '../components/insights/ExpensiveContracts';
import type {ContractPanelProps} from '../types/contracts';

export default function InsightsPage(props:ContractPanelProps){
 return <section className="insights-grid page-insights" aria-label="Insights"><CategoryCosts {...props}/><ExpensiveContracts {...props}/></section>;
}
