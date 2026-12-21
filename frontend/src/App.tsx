import { BrowserRouter, Routes, Route } from "react-router-dom";
import MarketDashboard from "./components/pages/MarketDashboard/MarketDashboard";
import StockDashboard from "./components/pages/StockDashboard/StockDashboard";
import CryptoDashboard from "./components/pages/CryptoDashboard/CryptoDashboard";
import CryptoDetailPage from "./components/pages/CryptoDashboard/CryptoDetailPage";
import FundsDashboard from "./components/pages/FundsDashboard/FundsDashboard";
import PortfolioDashboard from "./components/pages/PortfolioDashboard/PortfolioDashboard";

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route index element={<MarketDashboard />} />
        <Route path="stocks/:ticker" element={<StockDashboard />} />
        <Route path="crypto" element={<CryptoDashboard />} />
        <Route path="crypto/:symbol" element={<CryptoDetailPage />} />
        <Route path="funds" element={<FundsDashboard />} />
        <Route path="portfolio" element={<PortfolioDashboard />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
